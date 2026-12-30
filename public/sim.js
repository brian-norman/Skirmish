'use strict';
// Skirmish simulation. No DOM, no drawing: state in, state out.
// Everything a player (or AI, or one day a network peer) can do goes through
// Sim.order, Sim.place, Sim.placeWall and Sim.choose.
((root) => {
  const RULES = {
    daySeconds: 45, // one lap of the clock at normal speed
    evening: 16, // from this hour to the new day it is night: a picture (render.js), and bedtime for the Beekeeper (campaign.js)
    battleTick: 0.5, // seconds between dice rolls
    startTroops: 12,
    startKit: { barracks: 1, castle: 0, wall: 6, strike: 0 },
    dailyWalls: 4, // everyone gets these each morning
    wallBundle: 12, // the "walls" card in the daily choice
    troop: {
      speed: 50,
      contact: 20,
      sight: 75,
      leash: 115,
      wade: 0.33,
      turn: 1, // turn: radians a second while fighting
      help: 270,
      helpers: 2, // idle troops go to trouble this close to their post, this many to each attacker
      raze: 90,
      slack: 2,
    }, // with no trouble about, they pull down rival walls this close to their post,
    // hitting once every `slack` ticks: an ordered attack is quicker
    // Extra dice, best one counts. A charge needs `run` units of clear running, anywhere on land, and lasts for a few clashes.
    // A flank is hitting someone who is facing elsewhere (cosine of the angle below `side`). It is what makes surrounding people, and waiting for them in a forest, worth it.
    charge: { run: 90, clashes: 1 },
    flank: { side: 0.2 },
    mostDice: 2, // a second reason for an extra die brings no third one: it wins ties instead
    // Crates that parachute onto contested ground. Seconds, except r (the ring to hold) and troop counts.
    supply: {
      on: true,
      first: 16,
      every: 22,
      fall: 8,
      open: 7,
      life: 45,
      r: 66,
      reinforce: [10, 24],
      turncoat: 8,
      rush: 14,
      rushSpeed: 1.5,
      rushRun: 0.5,
      quick: 2,
    }, // rushRun: the share of a run-up that a charge needs in double time. quick: how much faster a `quick` player opens one
    // A wagon comes down like a crate, one for each of the other four kinds, but is too heavy to open. Whoever alone stands in its ring hitches up in `hitch`
    // seconds and walks it to their nearest base at `speed`, and gets `troops` there. Drive them off and it is yours to take home. A rival wall stops it
    // until those walking along have pulled it down. Left alone it stays `life` seconds.
    // Only in wars that began with `from` players or more.
    wagon: { on: true, from: 4, hitch: 3, speed: 18, troops: 20, life: 45 },
    strike: { r: 62, delay: 1.9, wall: 80, dies: 3 }, // an airstrike hits everyone in the ring, its owner too: roll this or less and die
    // The leader wears a crown once `lead` times as strong as the next player, until below `keep` times, from `from`
    // seconds on and with three or more sides left, or in a duel: a war of two from the start. Taking one of their buildings brings this many troops on the spot.
    crown: { on: true, lead: 1.25, keep: 1.1, from: 40, base: 30, barracks: 14, castle: 14 },
    // In a duel, the weaker player's buildings train faster by as much as the other is stronger, but `most` times
    // at most, so that the better player still wins. Not in the campaign.
    behind: { on: true, most: 1.15 },
    // Down to one base and under `under` of the strongest player: an extra die near that base, and its gate is
    // mended every morning. It lasts `days`, or until back to `until` of the strongest, which also earns another.
    stand: { on: true, under: 0.5, until: 0.7, aura: 170, days: 1 },
    // The endgame, once two sides are left and `from` days have passed, or after `late` days with any number, so that no
    // stand-off lasts: takeovers go `capture` times as fast, nobody is given walls, and every wall loses `wear` at dawn. A siege crate lands `first`
    // seconds in, then every dawn, announced `fall` seconds ahead: it takes `open` seconds in a ring of `r`, and brings `troops`
    // and, for `days`, siege power: walls break `raze` times as fast. Takeovers do not, so that whoever is attacked has time to come home. Anyone may concede.
    final: {
      on: true,
      from: 5,
      late: 8,
      capture: 2,
      wear: 40,
      first: 26,
      fall: 22.5,
      r: 90,
      open: 14,
      troops: 10,
      days: 1,
      raze: 4,
    },
    // spawnHours = X, captureHours = Y, houses = how many troops the building supports. Nobody is trained while rivals are taking it
    base: { r: 32, spawnHours: 1.5, captureHours: 10, attackRadius: 92, houses: 30 },
    barracks: { r: 21, spawnHours: 2, captureHours: 6, attackRadius: 74, houses: 12 },
    castle: { r: 23, captureHours: 6, attackRadius: 74, aura: 150 },
    wall: { length: 40, hp: 80, thick: 9, wear: 27 }, // hp = Z, one point per attacker per tick. Loses `wear` at dawn, unless it rings a base
    mend: { clear: 24 }, // a player who `mends` gets broken walls back at dawn, except where a rival stands this close
    gate: { radius: 132, segments: 20 },
    // Slow to wade (troop.wade), and whoever is in it never rolls an extra die.
    river: { on: true, width: 64 },
    bridge: { on: true, half: 46, wide: 24 }, // dry ground over the river: half its length, half its width
    // Forest: rivals only see who is inside from `spot` away.
    wood: { on: true, spot: 48 },
    // Each contour is a step up: an extra die against anyone on a lower one. Climbing goes at `up` of the usual speed and coming
    // down at `down`, in full when heading straight for or from the top, not at all along the slope or on the level top.
    hill: { on: true, rings: [1, 0.7, 0.4], up: 0.65, down: 1.35 },
    // Lakes and the sea are too deep to enter: troops walk round. The rest of the country is chosen in `survey`.
    water: { lakes: true, coast: true, margin: 26 }, // margin: how far from the shore a detour keeps
    neutrals: true, // unowned posts in the middle of the map
  };
  const HOUR = RULES.daySeconds / 24;
  const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];
  const NOBODY = -1;

  // ---- helpers ---------------------------------------------------------------
  const hyp = (x, y) => Math.sqrt(x * x + y * y),
    TAU = Math.PI * 2;
  // Online, every player runs this same simulation, so it must give identical results in every browser.
  // + - * / and sqrt are exact everywhere; the built-in sin, cos, atan2 and ** are not, so use these.
  const Q = Math.PI / 2;
  const sinr = (r) => {
    const q = r * r;
    return (
      r * (1 - (q / 6) * (1 - (q / 20) * (1 - (q / 42) * (1 - (q / 72) * (1 - (q / 110) * (1 - q / 156))))))
    );
  };
  const cosr = (r) => {
    const q = r * r;
    return 1 - (q / 2) * (1 - (q / 12) * (1 - (q / 30) * (1 - (q / 56) * (1 - (q / 90) * (1 - q / 132)))));
  };
  function sin(x) {
    const k = Math.round(x / Q),
      r = x - k * Q,
      m = ((k % 4) + 4) % 4;
    return m === 0 ? sinr(r) : m === 1 ? cosr(r) : m === 2 ? -sinr(r) : -cosr(r);
  }
  const cos = (x) => sin(x + Q);
  function atan2(y, x) {
    const ax = Math.abs(x),
      ay = Math.abs(y);
    if (!ax && !ay) return 0;
    let z = Math.min(ax, ay) / Math.max(ax, ay);
    for (let i = 0; i < 3; i++) z = z / (1 + Math.sqrt(1 + z * z));
    const q = z * z;
    let a = 8 * z * (1 - q * (1 / 3 - q * (1 / 5 - q * (1 / 7 - q * (1 / 9 - q / 11)))));
    if (ay > ax) a = Q - a;
    if (x < 0) a = Math.PI - a;
    return y < 0 ? -a : a;
  }
  // Which way something lies, to within half a degree and without a root: good enough for the way troops face, which is worked out for everyone on the move.
  function bearing(y, x) {
    const ax = Math.abs(x),
      ay = Math.abs(y);
    if (!ax && !ay) return 0;
    const z = Math.min(ax, ay) / Math.max(ax, ay);
    let a = z * (Q / 2 + 0.273 * (1 - z));
    if (ay > ax) a = Q - a;
    if (x < 0) a = Math.PI - a;
    return y < 0 ? -a : a;
  }
  function rnd(s) {
    s.rng = (s.rng + 0x6d2b79f5) | 0;
    let t = Math.imul(s.rng ^ (s.rng >>> 15), 1 | s.rng);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  }
  // Teams. Everyone has one, their own number unless the war is played in teams, and nobody (-1) is a team of its own.
  const team = (s, o) => (o < 0 ? NOBODY : s.players[o].team),
    ally = (s, a, b) => team(s, a) === team(s, b); // ally: the same player, or a teammate
  const d6 = (s) => 1 + Math.floor(rnd(s) * 6);
  // A mission of the campaign with rules of its own: no endgame, no wagons among the crates, no wear on walls. A `real` one is played by the rules of any other war.
  const tale = (s) => !!s.mission && !s.mission.real;
  function segDist(px, py, x1, y1, x2, y2) {
    const dx = x2 - x1,
      dy = y2 - y1,
      l = dx * dx + dy * dy;
    const k = l ? Math.max(0, Math.min(1, ((px - x1) * dx + (py - y1) * dy) / l)) : 0;
    return hyp(px - x1 - dx * k, py - y1 - dy * k);
  }
  const side = (ax, ay, bx, by, cx, cy) => (bx - ax) * (cy - ay) - (by - ay) * (cx - ax);
  const cross = (a, b, c, d, w) =>
    side(a, b, c, d, w.x1, w.y1) * side(a, b, c, d, w.x2, w.y2) < 0 &&
    side(w.x1, w.y1, w.x2, w.y2, a, b) * side(w.x1, w.y1, w.x2, w.y2, c, d) < 0;
  function segSeg(a, b) {
    if (cross(a.x1, a.y1, a.x2, a.y2, b)) return 0;
    return Math.min(
      segDist(a.x1, a.y1, b.x1, b.y1, b.x2, b.y2),
      segDist(a.x2, a.y2, b.x1, b.y1, b.x2, b.y2),
      segDist(b.x1, b.y1, a.x1, a.y1, a.x2, a.y2),
      segDist(b.x2, b.y2, a.x1, a.y1, a.x2, a.y2),
    );
  }
  const shrink = (w, by) => {
    const l = hyp(w.x2 - w.x1, w.y2 - w.y1) || 1,
      ux = ((w.x2 - w.x1) / l) * by,
      uy = ((w.y2 - w.y1) / l) * by;
    return { x1: w.x1 + ux, y1: w.y1 + uy, x2: w.x2 - ux, y2: w.y2 - uy };
  };
  function riverDist(s, x, y) {
    let m = 1e9;
    for (let i = 1; i < s.river.length; i++) {
      const a = s.river[i - 1],
        b = s.river[i];
      m = Math.min(m, segDist(x, y, a[0], a[1], b[0], b[1]));
    }
    return m;
  }

  // ---- the lie of the land ---------------------------------------------------
  // Forests and hills are made of circles, [x, y, r]. A bridge is [x, y, ux, uy]: its middle, and the way across.
  const WOOD = 1,
    within = (list, x, y, pad = 0) => {
      for (const c of list) {
        const dx = x - c[0],
          dy = y - c[1],
          r = c[2] + pad;
        if (dx * dx + dy * dy < r * r) return true;
      }
      return false;
    };
  const height = (s, x, y, hills = s.hills) => {
    let n = 0;
    const K = RULES.hill.rings;
    for (const c of hills) {
      const dx = x - c[0],
        dy = y - c[1],
        d = dx * dx + dy * dy;
      for (let i = K.length - 1; i >= n; i--) if (d < c[2] * K[i] * c[2] * K[i]) n = i + 1;
    }
    return n;
  }; // 0 on the flat
  // Which squares a forest (1) or a hill (2) reaches into, so that troops on plain ground need not ask every circle, and which circles, for those who
  // are not on plain ground. New ones must be a new list, or added to it. Afterwards AT is the square asked about, or -1 off the map.
  let AT = -1;
  const reaching = (s, list, name, far) => {
    if (AT < 0) return list;
    const g = cache(s).ground,
      a = g[name][AT];
    if (a) return a;
    const x = (Math.floor(AT / g.rows) + 0.5) * SC,
      y = ((AT % g.rows) + 0.5) * SC;
    return (g[name][AT] = list.filter((c) => hyp(c[0] - x, c[1] - y) < c[2] * far + SC));
  };
  function lay(s) {
    const c = cache(s);
    let g = c.ground;
    if (
      !g ||
      g.woods !== s.woods ||
      g.hills !== s.hills ||
      g.nw !== s.woods.length ||
      g.nh !== s.hills.length
    ) {
      g = c.ground = {
        woods: s.woods,
        hills: s.hills,
        nw: s.woods.length,
        nh: s.hills.length,
        cols: Math.ceil(s.w / SC),
        rows: Math.ceil(s.h / SC),
        cells: null,
        inWoods: [],
        onHills: [],
      };
      g.cells = new Uint8Array(g.cols * g.rows);
      const most = Math.max(...RULES.hill.rings);
      for (let i = 0; i < g.cols; i++)
        for (let j = 0; j < g.rows; j++)
          g.cells[i * g.rows + j] =
            (within(s.woods, (i + 0.5) * SC, (j + 0.5) * SC, SC) ? 1 : 0) +
            (s.hills.some((h) => hyp(h[0] - (i + 0.5) * SC, h[1] - (j + 0.5) * SC) < h[2] * most + SC)
              ? 2
              : 0);
    }
    return g;
  }
  // How steeply a step in the direction (ux, uy) climbs: 1 straight up a hill, -1 straight down, 0 along it, on the flat or on the level top.
  function climb(s, x, y, ux, uy, hills = s.hills) {
    const top = 1 - RULES.hill.rings[RULES.hill.rings.length - 1];
    let best = 0,
      m = null,
      md = 0; // where circles overlap, the one that stands highest here
    for (const c of hills) {
      const dx = c[0] - x,
        dy = c[1] - y,
        d = hyp(dx, dy),
        h = 1 - d / c[2];
      if (h > best) {
        best = h;
        m = c;
        md = d;
      }
    }
    return m && best < top ? ((m[0] - x) * ux + (m[1] - y) * uy) / md : 0;
  }
  function onBridge(s, x, y) {
    const B = RULES.bridge;
    for (const [bx, by, ux, uy] of s.bridges) {
      const dx = x - bx,
        dy = y - by;
      if (Math.abs(dx * ux + dy * uy) <= B.half && Math.abs(dy * ux - dx * uy) <= B.wide) return true;
    }
    return false;
  }
  // Whether a square is all river, all dry or both is worked out once, outside the state, like `deep`. A new river must be a new list.
  function banks(s) {
    const c = cache(s),
      half = RULES.river.width / 2;
    let g = c.wet;
    if (!g || g.river !== s.river || g.half !== half) {
      const cols = Math.ceil(s.w / RC),
        rows = Math.ceil(s.h / RC);
      g = c.wet = { river: s.river, half, cols, rows, cells: new Uint8Array(cols * rows) };
    }
    return g;
  }
  function inRiver(s, x, y) {
    const g = banks(s),
      half = g.half,
      i = Math.floor(x / RC),
      j = Math.floor(y / RC);
    if (i < 0 || j < 0 || i >= g.cols || j >= g.rows) return riverDist(s, x, y) < half;
    const k = i * g.rows + j;
    let v = g.cells[k];
    if (!v) {
      const d = riverDist(s, (i + 0.5) * RC, (j + 0.5) * RC);
      v = g.cells[k] = d < half - RC * 0.75 ? 2 : d > half + RC * 0.75 ? 1 : 3;
    } // 1 dry, 2 wet, 3: look closely
    return v === 3 ? riverDist(s, x, y) < half : v === 2;
  }
  const inWater = (s, x, y) => s.river.length > 0 && inRiver(s, x, y) && !onBridge(s, x, y);
  // ---- deep water ------------------------------------------------------------
  // s.coast is the outline of the land, empty when the land fills the map. s.lakes is a list of outlines. All are [x, y] corners.
  // What follows from them (which ground is dry, the ways round) is worked out once and kept outside the state.
  const inside = (v, x, y) => {
    let c = false;
    for (let i = 0, j = v.length - 1; i < v.length; j = i++) {
      const a = v[i],
        b = v[j];
      if (a[1] > y !== b[1] > y && x < ((b[0] - a[0]) * (y - a[1])) / (b[1] - a[1]) + a[0]) c = !c;
    }
    return c;
  };
  const shores = (s) => (s.coast.length ? [s.coast, ...s.lakes] : s.lakes);
  function shoreDist(s, x, y) {
    let m = 1e9;
    for (const v of shores(s))
      for (let i = 0, j = v.length - 1; i < v.length; j = i++)
        m = Math.min(m, segDist(x, y, v[j][0], v[j][1], v[i][0], v[i][1]));
    return m;
  }
  const SC = 32,
    RC = 16; // squares for the sea and the lie of the land, and for the river
  function chart(s) {
    const c = cache(s);
    let g = c.chart;
    if (!g || g.coast !== s.coast || g.lakes !== s.lakes || g.n !== s.lakes.length)
      g = c.chart = {
        coast: s.coast,
        lakes: s.lakes,
        n: s.lakes.length,
        cols: Math.ceil(s.w / SC),
        rows: Math.ceil(s.h / SC),
        cells: new Uint8Array(Math.ceil(s.w / SC) * Math.ceil(s.h / SC)),
        clear: new Float32Array(Math.ceil(s.w / SC) * Math.ceil(s.h / SC)),
        ways: null,
      };
    return g;
  }
  const sunk = (s, x, y) =>
    (s.coast.length > 0 && !inside(s.coast, x, y)) || s.lakes.some((l) => inside(l, x, y));
  function deep(s, x, y) {
    if (!s.coast.length && !s.lakes.length) return false;
    const g = chart(s),
      i = Math.floor(x / SC),
      j = Math.floor(y / SC);
    if (i < 0 || j < 0 || i >= g.cols || j >= g.rows) return sunk(s, x, y);
    const k = i * g.rows + j;
    let v = g.cells[k];
    if (!v) {
      const mx = (i + 0.5) * SC,
        my = (j + 0.5) * SC;
      v = g.cells[k] = shoreDist(s, mx, my) < SC ? 3 : sunk(s, mx, my) ? 2 : 1;
    } // 3: the shore runs through, so look closely
    return v === 3 ? sunk(s, x, y) : v === 2;
  }
  // Is there dry land all along a straight line?
  function dryWay(s, x1, y1, x2, y2) {
    if (!s.coast.length && !s.lakes.length) return true;
    const g = chart(s),
      ci = Math.floor(x1 / SC),
      cj = Math.floor(y1 / SC); // clear: how far the shore is at least from anywhere in the square, once asked. Most ways are shorter than that
    if (ci >= 0 && cj >= 0 && ci < g.cols && cj < g.rows) {
      const k = ci * g.rows + cj,
        room = (g.clear[k] ||= Math.max(0.5, shoreDist(s, (ci + 0.5) * SC, (cj + 0.5) * SC) - SC)),
        dx = x2 - x1,
        dy = y2 - y1;
      if (dx * dx + dy * dy < room * room) return true;
    }
    const lx = Math.min(x1, x2),
      hx = Math.max(x1, x2),
      ly = Math.min(y1, y2),
      hy = Math.max(y1, y2),
      dx = x2 - x1,
      dy = y2 - y1;
    for (const { v, box } of (g.lines ||= shores(s).map(outline))) {
      if (box[0] > hx || box[2] < lx || box[1] > hy || box[3] < ly) continue;
      for (let i = 0; i < v.length; i += 4) {
        const ax = v[i],
          ay = v[i + 1],
          bx = v[i + 2],
          by = v[i + 3];
        if ((ax < lx && bx < lx) || (ax > hx && bx > hx) || (ay < ly && by < ly) || (ay > hy && by > hy))
          continue;
        if (
          dx * (ay - y1) - dy * (ax - x1) > 0 !== dx * (by - y1) - dy * (bx - x1) > 0 &&
          side(ax, ay, bx, by, x1, y1) > 0 !== side(ax, ay, bx, by, x2, y2) > 0
        )
          return false;
      }
    }
    return true;
  }
  // A shore as one run of numbers, four to a stretch, and the box round it
  function outline(v) {
    const o = new Float64Array(v.length * 4),
      xs = v.map((p) => p[0]),
      ys = v.map((p) => p[1]);
    for (let i = 0, j = v.length - 1; i < v.length; j = i++)
      o.set([v[j][0], v[j][1], v[i][0], v[i][1]], i * 4);
    return { v: o, box: [Math.min(...xs), Math.min(...ys), Math.max(...xs), Math.max(...ys)] };
  }
  // The nearest dry ground, for anything that would otherwise end up in deep water.
  function ashore(s, x, y) {
    if (!deep(s, x, y)) return [x, y];
    for (let r = 8; r < s.w + s.h; r += 8)
      for (let i = 0; i < 24; i++) {
        const u = x + cos((i * TAU) / 24) * r,
          v = y + sin((i * TAU) / 24) * r;
        if (u > 8 && v > 8 && u < s.w - 8 && v < s.h - 8 && !deep(s, u, v)) return [u, v];
      }
    return [x, y];
  }
  function fords(s, x1, y1, x2, y2) {
    // how often a straight walk crosses the river
    let n = 0;
    const v = s.river;
    for (let i = 1; i < v.length; i++) {
      const a = v[i - 1],
        b = v[i];
      if (
        side(x1, y1, x2, y2, a[0], a[1]) > 0 !== side(x1, y1, x2, y2, b[0], b[1]) > 0 &&
        side(a[0], a[1], b[0], b[1], x1, y1) > 0 !== side(a[0], a[1], b[0], b[1], x2, y2) > 0
      )
        n++;
    }
    return n;
  }
  // Everywhere a detour can turn: both ends of each bridge, and points along the shores where the land bends round the water.
  // `far` is the quickest time between any two, `via` the first turn to take. Time is in units of dry walking.
  const slog = (s) => RULES.river.width * (1 / (s.wade || RULES.troop.wade) - 1);
  const leg = (s, a, b, c, d) =>
    dryWay(s, a, b, c, d) ? hyp(c - a, d - b) + fords(s, a, b, c, d) * slog(s) : 1e9;
  function ways(s) {
    const g = chart(s),
      W = g.ways,
      key = s.bridges.length + (s.wade || 0);
    if (W && W.key === key && W.river === s.river && W.bridges === s.bridges) return W;
    const P = [],
      h = RULES.bridge.half,
      m = RULES.water.margin; // [x, y, sideways x, y, how near counts as there]
    for (const [x, y, ux, uy] of s.bridges)
      P.push([x + ux * h, y + uy * h, -uy, ux, 16], [x - ux * h, y - uy * h, -uy, ux, 16]);
    for (const v of shores(s)) {
      let px = 1e9,
        py = 1e9;
      for (let i = 0; i < v.length; i++) {
        const a = v[(i + v.length - 1) % v.length],
          b = v[i],
          c = v[(i + 1) % v.length],
          l = hyp(c[0] - a[0], c[1] - a[1]) || 1;
        let nx = -(c[1] - a[1]) / l,
          ny = (c[0] - a[0]) / l;
        if (deep(s, b[0] + nx * 6, b[1] + ny * 6)) {
          nx = -nx;
          ny = -ny;
        } // towards the land
        if (nx * (a[0] + c[0] - 2 * b[0]) + ny * (a[1] + c[1] - 2 * b[1]) > -0.5) continue; // the water does not stick out here, so nobody turns
        const x = b[0] + nx * m,
          y = b[1] + ny * m;
        if (
          hyp(x - px, y - py) < 58 ||
          x < 12 ||
          y < 12 ||
          x > s.w - 12 ||
          y > s.h - 12 ||
          deep(s, x, y) ||
          shoreDist(s, x, y) < m * 0.6
        )
          continue;
        P.push([(px = x), (py = y), nx, ny, 30]);
      }
    }
    const n = P.length,
      B = s.bridges.length * 2,
      far = P.map((a, i) =>
        P.map((b, j) => (i === j ? 0 : i < B && j === (i ^ 1) ? 2 * h : leg(s, a[0], a[1], b[0], b[1]))),
      ),
      via = P.map(() => P.map((_, j) => j));
    for (let k = 0; k < n; k++)
      for (let i = 0; i < n; i++)
        if (far[i][k] < 1e9)
          for (let j = 0; j < n; j++)
            if (far[i][k] + far[k][j] < far[i][j] - 1e-6) {
              far[i][j] = far[i][k] + far[k][j];
              via[i][j] = via[i][k];
            }
    return (g.ways = { key, river: s.river, bridges: s.bridges, P, far, via });
  }
  // The quickest way between two places, by bridges and round lakes. a and b are its first and last turns, or -1 when straight is best.
  function quickest(s, x1, y1, x2, y2) {
    let cost = leg(s, x1, y1, x2, y2),
      a = -1,
      b = -1;
    const { P, far } = ways(s),
      ends = [];
    P.forEach((p, i) => {
      if (hyp(p[0] - x2, p[1] - y2) >= cost) return;
      const c = leg(s, p[0], p[1], x2, y2);
      if (c < cost) ends.push([i, c]);
    });
    P.forEach((p, i) => {
      const c = hyp(p[0] - x1, p[1] - y1);
      if (c >= cost || !ends.length) return;
      const q = leg(s, x1, y1, p[0], p[1]);
      if (q >= cost) return;
      for (const [j, e] of ends) {
        const all = q + far[i][j] + e;
        if (all < cost) {
          cost = all;
          a = i;
          b = j;
        }
      }
    });
    return { cost, a, b };
  }
  // Go round when the straight way is under deep water, or when a bridge is quicker than wading.
  function route(s, t) {
    if (!s.bridges.length && !s.lakes.length && !s.coast.length) return;
    if (fords(s, t.x, t.y, t.tx, t.ty) % 2 === 0 && dryWay(s, t.x, t.y, t.tx, t.ty)) return;
    const q = quickest(s, t.x, t.y, t.tx, t.ty);
    if (q.a >= 0) t.wp = turns(s, t, q.a, q.b);
  }
  function turns(s, t, a, b) {
    const { P, via } = ways(s),
      lane = ((t.id % 3) - 1) * 13,
      out = [];
    if (a < 0) return out;
    for (let i = a; ; i = via[i][b]) {
      const [x, y, u, v, r] = P[i],
        k = r === 16 ? lane : lane / 2;
      out.push([x + u * k, y + v * k, r]);
      if (i === b) return out;
    }
  }
  // Can this player not see that troop? Only forests hide anyone.
  function hidden(s, t, pid) {
    if (t.land !== WOOD || ally(s, t.o, pid)) return false;
    const R = RULES.wood.spot; // teammates share what they see
    for (const u of s.troops)
      if (ally(s, u.o, pid)) {
        const dx = u.x - t.x,
          dy = u.y - t.y;
        if (dx * dx + dy * dy < R * R) return false;
      }
    return !s.structs.some(
      (b) => ally(s, b.o, pid) && hyp(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius + 40,
    );
  }

  // Lookup tables live outside the state so the state stays plain JSON.
  const caches = new WeakMap();
  let last = null,
    lastCache = null; // asked for all the time, and nearly always for the same state
  const cache = (s) => {
    if (s === last) return lastCache;
    let c = caches.get(s);
    if (!c) caches.set(s, (c = { walls: null, troops: null }));
    last = s;
    return (lastCache = c);
  };
  const NONE = [],
    TC = 40,
    FC = 20,
    WC = 60;
  function wallGrid(s) {
    const c = cache(s);
    if (c.walls && c.list === s.walls) return c.walls; // a list swapped for another counts as changed
    c.list = s.walls;
    const cols = Math.ceil(s.w / WC),
      rows = Math.ceil(s.h / WC),
      g = (c.walls = { cols, rows, cells: Array(cols * rows).fill(NONE), byId: new Map() });
    for (const w of s.walls) {
      g.byId.set(w.id, w);
      const p = RULES.wall.thick + 8;
      for (
        let i = Math.max(0, Math.floor((Math.min(w.x1, w.x2) - p) / WC));
        i <= Math.min(cols - 1, Math.floor((Math.max(w.x1, w.x2) + p) / WC));
        i++
      )
        for (
          let j = Math.max(0, Math.floor((Math.min(w.y1, w.y2) - p) / WC));
          j <= Math.min(rows - 1, Math.floor((Math.max(w.y1, w.y2) + p) / WC));
          j++
        ) {
          const k = i * rows + j;
          g.cells[k] === NONE ? (g.cells[k] = [w]) : g.cells[k].push(w);
        }
    }
    return g;
  }
  function wallsNear(s, x, y) {
    const g = wallGrid(s),
      i = Math.floor(x / WC),
      j = Math.floor(y / WC);
    return i < 0 || j < 0 || i >= g.cols || j >= g.rows ? s.walls : g.cells[i * g.rows + j];
  }
  // Troops by square. Each square is a chain: head[k] is its first troop, as a place in s.troops, next[q] the one after q. x and y are where
  // they stand now, cell the square they stood in when it was filled, sides which teams a square holds, so most can be passed over.
  // Only squares in use are cleared, so a big empty map costs nothing. close, link: the same in squares half as wide.
  function gridTroops(s) {
    const c = cache(s),
      T = s.troops,
      n = T.length,
      cols = Math.floor(s.w / TC) + 1,
      rows = Math.floor(s.h / TC) + 1;
    let g = c.troops;
    if (!g || g.cols !== cols || g.rows !== rows || g.x.length < n) {
      const room = Math.max(256, n * 2),
        ints = (k) => new Int32Array(k);
      g = c.troops = {
        cols,
        rows,
        n: 0,
        reach: 0,
        head: ints(cols * rows).fill(-1),
        sides: ints(cols * rows),
        next: ints(room),
        cell: ints(room),
        x: new Float64Array(room),
        y: new Float64Array(room),
        closeRows: rows * 2,
        closeCols: cols * 2,
        close: ints(cols * rows * 4).fill(-1),
        link: ints(room),
        spot: ints(room),
        m: 0,
      };
    }
    const { head, sides, next, cell, x, y } = g;
    for (let q = 0; q < g.n; q++) {
      head[cell[q]] = -1;
      sides[cell[q]] = 0;
    }
    g.n = n;
    g.reach = 0;
    for (let q = n - 1; q >= 0; q--) {
      const t = T[q],
        tx = (x[q] = t.x),
        ty = (y[q] = t.y),
        k = (cell[q] =
          Math.max(0, Math.min(cols - 1, Math.floor(tx / TC))) * rows +
          Math.max(0, Math.min(rows - 1, Math.floor(ty / TC))));
      next[q] = head[k];
      head[k] = q;
      sides[k] |= 1 << s.players[t.o].team;
    }
    return g;
  }
  function gridClose(g) {
    const { x, y, close, link, spot, closeRows, closeCols, n } = g;
    for (let q = 0; q < g.m; q++) close[spot[q]] = -1;
    g.m = n;
    for (let q = 0; q < n; q++) {
      const k = (spot[q] =
        Math.max(0, Math.min(closeCols - 1, Math.floor(x[q] / FC))) * closeRows +
        Math.max(0, Math.min(closeRows - 1, Math.floor(y[q] / FC))));
      link[q] = close[k];
      close[k] = q;
    }
  }
  function nearestEnemy(s, t, R) {
    const { head, next, sides, cols, rows, x, y } = cache(s).troops,
      T = s.troops,
      P = s.players,
      mine = ~(1 << P[t.o].team),
      tx = t.x,
      ty = t.y;
    let best = null,
      bd = R * R;
    const i1 = Math.min(cols - 1, Math.floor((tx + R) / TC)),
      j0 = Math.max(0, Math.floor((ty - R) / TC)),
      j1 = Math.min(rows - 1, Math.floor((ty + R) / TC));
    for (let i = Math.max(0, Math.floor((tx - R) / TC)); i <= i1; i++)
      for (let j = j0; j <= j1; j++) {
        const k = i * rows + j;
        if (!(sides[k] & mine)) continue;
        for (let q = head[k]; q >= 0; q = next[q]) {
          const dx = x[q] - tx,
            dy = y[q] - ty,
            d = dx * dx + dy * dy;
          if (d >= bd) continue;
          const e = T[q];
          if (
            (1 << P[e.o].team) & mine &&
            !e.dead &&
            (e.land !== WOOD || d < RULES.wood.spot * RULES.wood.spot)
          ) {
            bd = d;
            best = e;
          }
        }
      }
    return best;
  }
  const BIG = new Set([
    'take',
    'out',
    'over',
    'day',
    'drop',
    'open',
    'aim',
    'boom',
    'crown',
    'stand',
    'final',
    'spent',
  ]); // never dropped, however busy the moment
  const emit = (s, k, o) => {
    if (s.ev.length < 400 || BIG.has(k)) s.ev.push({ k, ...o });
  };

  // ---- new game --------------------------------------------------------------
  // An empty map with players and nothing else. create() fills it by chance, campaign.js by hand.
  function blank({ players: n, w, h, seed = 1, colors = null, human = true }) {
    const s = {
      v: 1,
      n: 0,
      seed,
      rng: seed | 0,
      t: 0,
      day: 0,
      battle: 0,
      w,
      h,
      next: 1,
      over: null,
      players: [],
      troops: [],
      structs: [],
      walls: [],
      river: [],
      bridges: [],
      woods: [],
      hills: [],
      coast: [],
      lakes: [],
      drops: [],
      bombs: [],
      nextDrop: RULES.supply.first,
      crown: NOBODY,
      morrow: null,
      final: null,
      siegeAt: 0,
      ev: [],
      clocks: null,
      crates: null,
      place: null,
    };
    for (let i = 0; i < n; i++)
      s.players.push({
        id: i,
        team: i,
        color: colors ? colors[i] : i,
        ai: !(human && i === 0),
        alive: true,
        inv: { ...RULES.startKit },
        offer: null,
        spur: 1,
        kills: 0,
        lost: 0,
        taken: 0,
        mind: null,
        stand: false,
        stood: 0,
        siege: 0,
        rush: 0,
        opened: 0,
        by: NOBODY,
      }); // by: who took their last base
    return s;
  }
  // The lie of the land. A country is a shape (the outline of its land) and a climate (what grows on it). Whatever is
  // drawn, seats are treated alike: bays bite between bases, never at one, and what a climate adds is set out per seat, or
  // alternates round the map so that every base lies between two different regions.
  const SHAPES = {
    plains: { name: 'Open plains', odds: 3 },
    valley: { name: 'The long valley', odds: 2, ratio: 0.6 },
    island: { name: 'The island', odds: 3, coast: 0.45, size: 1.06, ratio: 0.8 },
    bay: { name: 'The great bay', odds: 3, coast: 0.8, size: 1.06, bays: 1 },
    narrows: { name: 'The narrows', odds: 3, coast: 0.8, size: 1.08, bays: 2 },
    headlands: { name: 'The headlands', odds: 3, coast: 0.6, size: 1.1, bays: 9, ratio: 0.8 },
    mere: { name: 'The great lake', odds: 3, size: 1.05, mere: true, ratio: 0.82 },
    // Built of parts, in LANDS below
    continents: { name: 'The continents', odds: 5, size: 1.14, ratio: 0.8, land: 'continents' },
    isles: { name: 'The archipelago', odds: 3, size: 1.12, ratio: 0.82, land: 'isles' },
    ragged: { name: 'The broken coast', odds: 4, size: 1.1, ratio: 0.8, land: 'ragged' },
    // One great landmark in the middle, with the castle in it
    peak: { name: 'The great mountain', odds: 3, heart: 'peak', dry: true },
    wildwood: { name: 'The old forest', odds: 3, heart: 'wildwood', dry: true },
    moat: { name: 'The river isle', odds: 3, heart: 'moat' },
  };
  // woods, hills: how many more each seat gets than usual. lakes: how many each. river: how likely one is. form: which hills it has most of. ponds: its lakes are many and small.
  const CLIMATES = {
    meadow: { name: 'gentle meadows', woods: 0, hills: 0, lakes: 0, river: 0.85 },
    forest: { name: 'deep forest', woods: 2, hills: 0, lakes: 0, river: 0.6, big: true },
    highland: { name: 'high ground', woods: -1, hills: 2, lakes: 0, river: 0.5 },
    lakes: { name: 'a land of lakes', woods: 0, hills: 0, lakes: 1, river: 0.4 },
    ranges: { name: 'mountain ranges', woods: 0, hills: 1, lakes: 0, river: 0.4, form: 'range' },
    fens: { name: 'misty fens', woods: 1, hills: -1, lakes: 3, river: 0.3, ponds: true },
  };
  function draw(s, table) {
    const ks = Object.keys(table);
    let q = rnd(s) * ks.reduce((n, k) => n + (table[k].odds || 1), 0);
    for (const k of ks) if ((q -= table[k].odds || 1) < 0) return k;
    return ks[0];
  }
  // teams: a number for each player, or null for everyone against everyone. Teammates get bases next to each other.
  function create({
    players = 4,
    seed = 1,
    colors = null,
    human = true,
    shape = null,
    climate = null,
    teams = null,
  } = {}) {
    const n = players,
      s = blank({ players, w: 0, h: 0, seed, colors, human }),
      G = RULES.gate;
    if (teams) {
      s.teams = true;
      for (const p of s.players) p.team = teams[p.id];
    }
    const seat = s.players
      .map((p) => p.id)
      .sort((a, b) => team(s, a) - team(s, b) || a - b)
      .reduce((at, id, i) => {
        at[id] = i;
        return at;
      }, []); // where on the ring each player sits
    let form = draw(s, SHAPES),
      air = draw(s, CLIMATES);
    const luck = rnd(s);
    if (shape) form = shape;
    let mixed = luck < (form === 'continents' ? 0.85 : n > 4 ? 0.75 : n > 3 ? 0.4 : 0);
    if (climate) {
      air = climate;
      mixed = climate === 'mixed';
    }
    if (n < 3 && form === 'headlands') form = 'narrows'; // two bays either way
    if (
      (!RULES.water.coast && (SHAPES[form].coast || SHAPES[form].land)) ||
      (!RULES.river.on && SHAPES[form].heart === 'moat') ||
      (!RULES.water.lakes && SHAPES[form].mere)
    )
      form = 'plains';
    const F = SHAPES[form],
      ratio = F.ratio || 0.74,
      wide = (1250 + n * 160) * (F.size || 1) * Math.sqrt(0.74 / ratio),
      w = (s.w = Math.round(wide)),
      h = (s.h = Math.round(wide * ratio)),
      cx = w / 2,
      cy = h / 2;
    // Turn the ring of bases so that nobody is hemmed in more than anyone else. The best of a few is even enough, and still varied.
    const home = (a0, i) => [
      cx + cos(a0 + (i * TAU) / n) * (w / 2 - 205),
      cy + sin(a0 + (i * TAU) / n) * (h / 2 - 205),
    ];
    let a0 = 0,
      even = -1;
    for (let k = 0; k < 6; k++) {
      const a = rnd(s) * TAU,
        at = Array.from({ length: n }, (_, i) => home(a, i)),
        apart = (p, q) => hyp(p[0] - q[0], p[1] - q[1]);
      const press = at.map((p) =>
          at.reduce((t, q) => (p === q ? t : t + 1 / (apart(p, q) * apart(p, q))), 0),
        ),
        e = n < 3 ? apart(...at) / w : Math.min(...press) / Math.max(...press); // how much rivals bear down on each seat
      if (e > even) {
        even = e;
        a0 = a;
      }
    }
    for (let i = 0; i < n; i++) addStruct(s, 'base', i, ...home(a0, seat[i]));
    const parts = F.land ? LANDS[F.land](s, a0) : {},
      group = parts.group || ((i) => i);
    if (F.land) mould(s, parts.field);
    else if (F.coast) makeCoast(s, a0, F);
    if (F.mere) {
      const k = 0.8 + rnd(s) * 0.25;
      s.lakes.push(pool(s, cx, cy, Math.min(w * 0.17, h * 0.24) * k, 0.05));
    }
    for (const b of [...s.structs]) {
      const { x, y, o: i } = b;
      for (let k = 0; k < G.segments; k++) {
        const p = (k * TAU) / G.segments,
          q = ((k + 1) * TAU) / G.segments;
        addWall(
          s,
          i,
          x + cos(p) * G.radius,
          y + sin(p) * G.radius,
          x + cos(q) * G.radius,
          y + sin(q) * G.radius,
        );
      }
      for (let k = 0; k < RULES.startTroops; k++) {
        const r = (k * TAU) / RULES.startTroops;
        addTroop(s, i, x + cos(r) * 58, y + sin(r) * 58);
      }
    }
    const A = CLIMATES[mixed ? 'meadow' : air];
    if (F.heart === 'moat') moat(s);
    else if (RULES.river.on && rnd(s) < A.river && !F.land && !F.dry) makeRiver(s, a0);
    if (RULES.neutrals) {
      if (F.mere)
        for (const i of [0, Math.floor(n / 2)]) {
          // one on either shore, each halfway between two bases, or the only one would be somebody's gift
          const a = a0 + ((i + 0.5) * TAU) / n;
          let r = 0;
          while (
            r < 0.4 &&
            (deep(s, cx + cos(a) * w * r, cy + sin(a) * h * r) ||
              shoreDist(s, cx + cos(a) * w * r, cy + sin(a) * h * r) < 64)
          )
            r += 0.01;
          scatter(s, 'castle', cx + cos(a) * w * r, cy + sin(a) * h * r, 200);
        }
      else if (parts.castles)
        for (const a of parts.castles) {
          let r = 0.3,
            p; // inland from the middle, as far as a castle needs
          do p = spot(s)(a, (r += 0.01));
          while (
            r < 0.7 &&
            (deep(s, ...p) ||
              shoreDist(s, ...p) < 105 ||
              s.structs.some((b) => b.k === 'castle' && hyp(b.x - p[0], b.y - p[1]) < 330))
          );
          scatter(s, 'castle', ...p, 200);
        }
      else scatter(s, 'castle', cx, cy, 260);
      for (let i = 0; i < n; i++) {
        if (parts.posts?.[i]) {
          scatter(s, 'barracks', ...parts.posts[i], 260);
          continue;
        }
        const a = a0 + ((i + 0.5) * TAU) / n;
        scatter(s, 'barracks', cx + cos(a) * w * 0.26, cy + sin(a) * h * 0.26, 260);
      }
    }
    if (F.heart === 'peak' && RULES.hill.on) {
      const r = 150 + n * 7,
        a = rnd(s) * TAU;
      s.hills.push([Math.round(cx), Math.round(cy), r]);
      for (let i = 0; i < 3; i++)
        s.hills.push(
          ...ground(
            [[r * 0.78, 0, r * (0.5 + rnd(s) * 0.12)]],
            cx,
            cy,
            cos(a + (i * TAU) / 3),
            sin(a + (i * TAU) / 3),
          ),
        );
    }
    if (F.heart === 'wildwood' && RULES.wood.on)
      for (const [far, r, m] of [
        [122, 76, 7],
        [222, 66, 8 + n],
      ]) {
        const a = rnd(s) * TAU;
        for (let i = 0; i < m; i++) {
          const q = a + ((i + (rnd(s) - 0.5) * 0.4) * TAU) / m;
          s.woods.push([
            Math.round(cx + cos(q) * far),
            Math.round(cy + sin(q) * far),
            Math.round(r * (0.85 + rnd(s) * 0.25)),
          ]);
        }
      } // a clearing in the middle, for the castle
    const flood = (c) => s.lakes.push(pool(s, c[0], c[1], c[2] / 1.12, 0.06)); // [x, y, r] is the room a lake may take up
    if (RULES.water.lakes)
      for (let k = A.lakes - (A.ponds && n > 5 ? 1 : 0); k > 0; k--)
        grow(s, a0, 'lake', A.ponds ? pond : lake(s, 150)).forEach(flood);
    // Regions, on a mixed map: one between each two bases, of two to four kinds in turn. On the continents, one to each.
    const kinds = [];
    if (mixed) {
      const all = Object.keys(CLIMATES).slice(1);
      for (let i = all.length - 1; i > 0; i--) {
        const j = Math.floor(rnd(s) * (i + 1));
        [all[i], all[j]] = [all[j], all[i]];
      }
      const m = n % 3 === 0 || (n % 2 && rnd(s) < 0.5) ? 3 : 2;
      for (let i = 0; i < n; i++) kinds.push(all[parts.group ? group(i) : i % m]);
      if (!parts.group && n % m === 1) kinds[n - 1] = all[2];
    }
    const each = (kind, times, f) =>
        kinds.forEach((k, i) => {
          if (k === kind) for (let j = 0; j < times; j++) f(i);
        }),
      off = parts.group ? 0 : 0.5;
    if (RULES.water.lakes) {
      each('lakes', 1, (i) => patch(s, a0, i + off, 'lake', lake(s, 230)).forEach(flood));
      each('fens', 4, (i) => patch(s, a0, i + off, 'lake', pond).forEach(flood));
    }
    if (RULES.bridge.on && s.river.length) makeBridges(s, F.heart === 'moat' ? a0 : null);
    if (RULES.hill.on) {
      each('highland', 3, (i) => s.hills.push(...patch(s, a0, i + off, 'hill', hill(84))));
      each('ranges', 2, (i) => s.hills.push(...patch(s, a0, i + off, 'hill', hill(72, 'range'))));
      for (let k = 1 + A.hills - (n > 5 && A.hills > 0 ? 1 : 0); k > 0; k--)
        s.hills.push(...grow(s, a0, 'hill', hill(A.hills ? 82 : 74, A.form)));
    }
    if (RULES.wood.on) {
      each('forest', 4, (i) => s.woods.push(...patch(s, a0, i + off, 'wood', wood(true))));
      each('fens', 2, (i) => s.woods.push(...patch(s, a0, i + off, 'wood', wood(false, 'grove'))));
      for (let k = Math.max(1, (n < 3 ? 3 : n < 6 ? 2 : 1) + A.woods); k > 0; k--)
        s.woods.push(...grow(s, a0, 'wood', wood(A.big)));
    }
    const B = s.structs.filter((b) => b.k === 'base');
    s.place = [form, mixed ? 'mixed' : air];
    if (form !== 'plains' && s.structs.some((b) => quickest(s, B[0].x, B[0].y, b.x, b.y).cost >= 1e9))
      return create({ players, seed: seed + 7919, colors, human, teams, shape: 'plains', climate: 'meadow' }); // somebody is cut off: never seen, never allowed
    return s;
  }
  // What to call a map, for anyone who looks at it.
  const country = (s) =>
    s.place
      ? `${SHAPES[s.place[0]].name}: ${s.place[1] === 'mixed' ? 'a land of many kinds' : CLIMATES[s.place[1]].name}`
      : '';
  // A lake with a wobbly shore, at most 1 + 2 * wild times r across.
  function pool(s, x, y, r, wild) {
    const a = rnd(s) * TAU,
      b = rnd(s) * TAU,
      long = 1 - rnd(s) * 0.22,
      turn = rnd(s) * TAU,
      c = cos(turn),
      q = sin(turn),
      n = Math.max(18, Math.round(r / 8)),
      out = [];
    for (let i = 0; i < n; i++) {
      const t = (i * TAU) / n,
        k = r * (1 + wild * (cos(2 * t + a) + cos(3 * t + b))),
        u = cos(t) * k,
        v = sin(t) * k * long;
      out.push([Math.round(x + u * c - v * q), Math.round(y + u * q + v * c)]);
    }
    return out;
  }
  // The coast: something between a circle and a rectangle, with a wobble, and bays biting in halfway between bases.
  function makeCoast(s, a0, F) {
    const n = s.players.length,
      N = 120,
      bases = s.structs,
      gap = (i) => a0 + ((i + 0.5) * TAU) / n,
      first = Math.floor(rnd(s) * n),
      bays = [];
    if (F.bays)
      for (let i = 0; i < Math.min(n, F.bays); i++)
        bays.push([
          gap(F.bays === 2 ? first + i * Math.floor(n / 2) : first + i),
          F.bays > 2 ? 0.34 + rnd(s) * 0.06 : F.bays === 2 ? 0.44 + rnd(s) * 0.12 : 0.55 + rnd(s) * 0.15,
        ]);
    const wide = Math.min(0.8, ((0.46 * TAU) / n) * (F.bays === 1 ? 1.15 : 1)),
      p = [0, 1, 2].map(() => rnd(s) * TAU),
      v = [];
    for (let i = 0; i < N; i++) {
      const a = (i * TAU) / N,
        c = cos(a),
        q = sin(a),
        box = 1 / Math.sqrt(Math.sqrt(c * c * c * c + q * q * q * q));
      let r = 1 + (box - 1) * F.coast + 0.035 * (cos(2 * a + p[0]) + cos(3 * a + p[1]) + cos(5 * a + p[2]));
      for (const [at, deep] of bays) {
        let d = a - at;
        d -= TAU * Math.round(d / TAU);
        d /= wide;
        if (d * d < 1) r *= 1 - deep * (1 - d * d) * (1 - d * d);
      }
      let x = s.w / 2 + c * r * (s.w / 2 - 20),
        y = s.h / 2 + q * r * (s.h / 2 - 20);
      for (const b of bases) {
        const dx = x - b.x,
          dy = y - b.y,
          l = hyp(dx, dy),
          R = RULES.gate.radius + 62;
        if (l < R) {
          x = b.x + (dx / l) * R;
          y = b.y + (dy / l) * R;
        }
      } // room to walk round every gate
      v.push([
        Math.round(Math.max(10, Math.min(s.w - 10, x))),
        Math.round(Math.max(10, Math.min(s.h - 10, y))),
      ]);
    }
    // Straight shores between two corners can still cut close: move both corners out until they do not.
    for (let k = 0; k < 6; k++)
      for (let i = 0; i < N; i++)
        for (const b of bases) {
          const p = v[i],
            q = v[(i + 1) % N],
            d = segDist(b.x, b.y, ...p, ...q);
          if (d < RULES.gate.radius + 44)
            for (const c of [p, q]) {
              const l = hyp(c[0] - b.x, c[1] - b.y);
              for (const j of [0, 1])
                c[j] = Math.max(
                  10,
                  Math.min((j ? s.h : s.w) - 10, Math.round(c[j] + ((c[j] - (j ? b.y : b.x)) / l) * 9)),
                );
            }
        }
    if (bases.every((b) => inside(v, b.x, b.y))) s.coast = v;
  }
  // ---- worlds built of parts ---------------------------------------------------
  // A field says how far inside the land a spot is, below 0 in the sea. It is put together from round and long pieces of land (`bar`, a circle when both
  // ends are the same) with `join`, which rounds off the corner where two meet, and the sea is cut out of it with `cut`. mould() finds the shore: where the field is 0.
  const bar = (x, y, [ax, ay], [bx, by], r) => r - segDist(x, y, ax, ay, bx, by);
  const join = (a, b, k = 60) => {
      const h = Math.max(0, k - Math.abs(a - b));
      return Math.max(a, b) + (h * h) / (4 * k);
    },
    cut = (a, b, k = 60) => -join(-a, -b, k);
  // Smooth chance, from -1 to 1, with bumps about `cell` across
  function bumps(s, cell) {
    const n = Math.ceil(s.w / cell) + 2,
      m = Math.ceil(s.h / cell) + 2,
      v = Array.from({ length: n * m }, () => rnd(s) * 2 - 1);
    return (x, y) => {
      const i = Math.max(0, Math.min(n - 2, Math.floor(x / cell))),
        j = Math.max(0, Math.min(m - 2, Math.floor(y / cell)));
      let u = Math.max(0, Math.min(1, x / cell - i)),
        w = Math.max(0, Math.min(1, y / cell - j));
      u *= u * (3 - 2 * u);
      w *= w * (3 - 2 * w);
      return (
        (v[i * m + j] * (1 - u) + v[(i + 1) * m + j] * u) * (1 - w) +
        (v[i * m + j + 1] * (1 - u) + v[(i + 1) * m + j + 1] * u) * w
      );
    };
  }
  // Each gives the field, and where the grey castles and posts go. posts: one for each gap between two bases, or the usual place. group: which region a seat belongs to.
  const LANDS = {
    // Two to four of them, each with a castle at its heart, and a land bridge with a post on it between neighbours. Teams of the same size get one each.
    // They also meet in the middle, or there would be no place as far from everyone for the siege crate.
    continents(s, a0) {
      const n = s.players.length,
        k = n < 4 ? n : n < 6 ? 2 : n < 7 ? (rnd(s) < 0.5 ? 2 : 3) : n < 8 ? 3 : rnd(s) < 0.5 ? 2 : 4,
        first = (g) => Math.ceil((g * n) / k),
        group = (i) => {
          let g = 0;
          while (g < k - 1 && i >= first(g + 1)) g++;
          return g;
        };
      const at = spot(s),
        mid = [s.w / 2, s.h / 2],
        A = bumps(s, 230),
        B = bumps(s, 95),
        wide = 92 + rnd(s) * 26,
        open = Math.min(0.42, 1.5 / n),
        land = [[mid, mid, 150]],
        sounds = [],
        posts = [],
        castles = []; // open: how fast a sound widens towards the ocean
      for (let g = 0; g < k; g++) {
        const gap = (first(g) + n - 1) % n,
          a = a0 + ((gap + 0.5) * TAU) / n,
          end = at(a, 1),
          p = at(a, 0.53 + rnd(s) * 0.07),
          dx = end[0] - mid[0],
          dy = end[1] - mid[1],
          l = hyp(dx, dy),
          far = hyp(p[0] - mid[0], p[1] - mid[1]),
          half = (wide + far * open + 80) / l,
          u = -dy * half,
          v = dx * half;
        sounds.push([dx / l, dy / l]);
        land.push([[p[0] - u, p[1] - v], [p[0] + u, p[1] + v], 86]);
        posts[gap] = p;
        const c = a0 + (((first(g) + first(g + 1) - 1) / 2) * TAU) / n;
        castles.push(c);
        land.push([mid, at(c, 0.3), 80]);
      }
      return {
        group,
        posts,
        castles,
        field(x, y) {
          const z = 46 * A(x, y) + 20 * B(x, y),
            dx = x - mid[0],
            dy = y - mid[1];
          let f = island(s, x, y, 0.55) - 24 + z;
          for (const [u, v] of sounds) {
            const l = dx * u + dy * v;
            f = cut(f, (l > 0 ? Math.abs(dx * v - dy * u) - l * open : hyp(dx, dy)) - wide + z);
          }
          for (const [p, q, r] of land) f = join(f, bar(x, y, p, q, r + z * 0.3), 80);
          return f;
        },
      };
    },
    // An island for everyone, a small one between each two neighbours with a post on it, and one in the middle with the castle, all joined by strips of land.
    isles(s, a0) {
      const n = s.players.length,
        at = spot(s),
        mid = [s.w / 2, s.h / 2],
        A = bumps(s, 150),
        B = bumps(s, 70),
        B0 = s.structs.map((b) => [b.x, b.y]),
        seats = Array.from({ length: n }, (_, i) => {
          const p = at(a0 + (i * TAU) / n, 0.7);
          return B0.reduce((a, b) => (hyp(b[0] - p[0], b[1] - p[1]) < hyp(a[0] - p[0], a[1] - p[1]) ? b : a));
        });
      const land = [[mid, mid, 170 + n * 8]],
        posts = [];
      for (let i = 0; i < n; i++) {
        const b = seats[i],
          c = seats[(i + 1) % n],
          p = (posts[i] = at(a0 + ((i + 0.5) * TAU) / n, 0.62 + rnd(s) * 0.12)),
          q = [b[0] + (mid[0] - b[0]) * 0.18, b[1] + (mid[1] - b[1]) * 0.18];
        land.push([b, q, n < 6 ? 262 : 230], [p, p, 122], [b, p, 62], [p, c, 62], [b, mid, 66]);
      }
      return {
        posts,
        field(x, y) {
          let f = -1e9;
          const z = 20 * A(x, y) + 8 * B(x, y);
          for (const [p, q, r] of land) f = join(f, bar(x, y, p, q, r > 100 ? r + z : r + z * 0.4), 50);
          return f;
        },
      };
    },
    // Inlets and lakes wherever chance puts them
    ragged(s) {
      const mid = [s.w / 2, s.h / 2],
        A = bumps(s, 330),
        B = bumps(s, 150),
        C = bumps(s, 75),
        low = 40 + rnd(s) * 40;
      return {
        field(x, y) {
          let f =
            Math.min(170, island(s, x, y, 0.55)) * 0.9 - low + 150 * A(x, y) + 75 * B(x, y) + 22 * C(x, y);
          for (const b of s.structs) f = join(f, bar(x, y, [b.x, b.y], mid, 92));
          return f;
        },
      };
    },
  };
  const spot = (s) => (a, far) => [s.w / 2 + (cos(a) * far * s.w) / 2, s.h / 2 + (sin(a) * far * s.h) / 2];
  function island(s, x, y, square) {
    const u = (x - s.w / 2) / (s.w / 2 - 20),
      v = (y - s.h / 2) / (s.h / 2 - 20),
      round = hyp(u, v),
      box = Math.sqrt(Math.sqrt(u * u * u * u + v * v * v * v));
    return ((1 - round + (round - box) * square) * s.h) / 2;
  }
  // The biggest land there is becomes the coast, and the water inside it lakes. Every base gets room to walk round its gate.
  function mould(s, field) {
    const q = 24,
      n = Math.ceil(s.w / q) + 1,
      m = Math.ceil(s.h / q) + 1,
      R = RULES.gate.radius + 72,
      f = new Float64Array(n * m),
      bases = s.structs.filter((b) => b.k === 'base');
    for (let i = 0; i < n; i++)
      for (let j = 0; j < m; j++) {
        const x = i * q,
          y = j * q;
        let v = field(x, y);
        for (const b of bases) v = join(v, R - hyp(x - b.x, y - b.y), 40);
        f[i * m + j] = Math.min(v, Math.min(x, s.w - x, y, s.h - y) - 14) || 1e-6;
      }
    // Walk round each square: where the land ends the shore comes in, and it goes out again where the land begins. An edge is its first corner, and which way it runs.
    const next = new Map(),
      onEdge = (e) => {
        const c = e >> 1,
          i = Math.floor(c / m),
          j = c % m,
          d = e % 2 ? 1 : m,
          k = f[c] / (f[c] - f[c + d]);
        return e % 2 ? [i * q, (j + k) * q] : [(i + k) * q, j * q];
      };
    for (let i = 0; i < n - 1; i++)
      for (let j = 0; j < m - 1; j++) {
        const c = i * m + j,
          ring = [c, c + m, c + m + 1, c + 1],
          edge = [c * 2, (c + m) * 2 + 1, (c + 1) * 2, c * 2 + 1],
          land = ring.map((k) => f[k] > 0);
        for (let k = 0; k < 4; k++)
          if (land[k] && !land[(k + 1) % 4]) {
            let o = (k + 1) % 4;
            while (land[o] || !land[(o + 1) % 4]) o = (o + 1) % 4;
            next.set(edge[k], edge[o]);
          }
      }
    const loops = [];
    for (const from of next.keys()) {
      const v = [];
      for (let e = from; next.has(e);) {
        v.push(onEdge(e));
        const to = next.get(e);
        next.delete(e);
        e = to;
      }
      if (v.length > 5) loops.push(v);
    }
    const area = (v) => {
        let a = 0;
        for (let i = 0, j = v.length - 1; i < v.length; j = i++) a += v[j][0] * v[i][1] - v[i][0] * v[j][1];
        return a / 2;
      },
      smooth = (v) => {
        for (let k = 0; k < 3; k++)
          v = v.map((p, i) => {
            const a = v[(i + v.length - 1) % v.length],
              b = v[(i + 1) % v.length];
            return [(a[0] + 2 * p[0] + b[0]) / 4, (a[1] + 2 * p[1] + b[1]) / 4];
          });
        const out = [];
        for (const p of v)
          if (!out.length || hyp(p[0] - out[out.length - 1][0], p[1] - out[out.length - 1][1]) >= 34)
            out.push(p);
        return out.map((p) => p.map(Math.round));
      };
    const all = loops.map((v) => [v, Math.abs(area(v))]).sort((a, b) => b[1] - a[1]);
    if (!all.length) return;
    s.coast = smooth(all[0][0]);
    s.lakes = all
      .slice(1)
      .filter(
        ([v, a]) =>
          a > 14000 &&
          inside(all[0][0], ...v[0]) &&
          !all.slice(1).some(([o, b]) => b > a && inside(o, ...v[0])),
      )
      .map(([v]) => smooth(v)); // a puddle is not worth the way round it, and an island in a lake is out of reach
  }
  // Bridges sit evenly along the part of the river that is on the map, clear of buildings.
  function makeBridges(s, ring = null) {
    // ring: round a moat, one facing every base instead
    const v = s.river,
      on = [];
    for (let i = 1; i < v.length - 1; i++)
      if (
        v[i][0] > 70 &&
        v[i][1] > 70 &&
        v[i][0] < s.w - 70 &&
        v[i][1] < s.h - 70 &&
        !deep(s, ...v[i]) &&
        (!shores(s).length || shoreDist(s, ...v[i]) > 85)
      )
        on.push(i);
    const n = s.players.length,
      want = ring !== null ? n : n < 4 ? 2 : n < 6 ? 3 : 4,
      shift = (rnd(s) - 0.5) * 0.12;
    for (let k = 0; k < want; k++) {
      const mid = (k + 0.5) / want + (k * 2 + 1 < want ? shift : k * 2 + 1 > want ? -shift : 0),
        c = [s.w / 2 + cos(ring + (k * TAU) / n) * s.w, s.h / 2 + sin(ring + (k * TAU) / n) * s.h],
        far = (i) =>
          ring !== null ? hyp(v[i][0] - c[0], v[i][1] - c[1]) : Math.abs(on.indexOf(i) / on.length - mid),
        order = [...on].sort((a, b) => far(a) - far(b) || a - b);
      for (const i of order) {
        const [x, y] = v[i],
          dx = v[i + 1][0] - v[i - 1][0],
          dy = v[i + 1][1] - v[i - 1][1],
          l = hyp(dx, dy) || 1;
        if (
          s.structs.some((b) => hyp(b.x - x, b.y - y) < (b.k === 'base' ? RULES.gate.radius + 70 : 100)) ||
          s.bridges.some((b) => hyp(b[0] - x, b[1] - y) < (ring !== null ? 170 : 260))
        )
          continue;
        s.bridges.push([x, y, -dy / l, dx / l]);
        break;
      }
    }
  }
  // Is there room for a forest, hill or lake here? Lakes keep far enough from everything to leave a way round.
  function room(s, u, v, r, lake, hill) {
    const pad = lake ? 74 : 18;
    return (
      u > r + pad &&
      v > r + pad &&
      u < s.w - r - pad &&
      v < s.h - r - pad &&
      (!s.river.length || riverDist(s, u, v) > r + RULES.river.width / 2 + (lake ? 30 : 8)) &&
      !s.bridges.some((b) => hyp(b[0] - u, b[1] - v) < r + 80) &&
      (!shores(s).length || (!deep(s, u, v) && shoreDist(s, u, v) > r + (lake ? 74 : 12))) &&
      s.structs.every(
        (b) =>
          hyp(b.x - u, b.y - v) >
          r +
            (b.k === 'base'
              ? RULES.gate.radius + (lake ? 74 : 34)
              : lake
                ? 80
                : hill
                  ? 0
                  : RULES[b.k].r + 18),
      ) &&
      !within(s.woods, u, v, r + 22) &&
      !within(s.hills, u, v, r + 22)
    );
  }
  const ground = (form, x, y, c, q) =>
    form.map(([u, v, r]) => [Math.round(x + u * c - v * q), Math.round(y + u * q + v * c), Math.round(r)]);
  // What grows: circles round [0, 0], drawn anew at every try. Whoever finds no room for a big one in half the tries gets a small one.
  const row = (n, r, step, bend, size = () => 1) =>
    Array.from({ length: n }, (_, i) => {
      const u = i - (n - 1) / 2,
        a = u * bend,
        d = bend ? (step * r) / bend : 0;
      return bend ? [sin(a) * d, (1 - cos(a)) * d, r * size(i)] : [u * step * r, 0, r * size(i)];
    }); // a chain of circles, bent into an arc
  const turned = (s, form) => {
      const a = rnd(s) * TAU;
      return ground(form, 0, 0, cos(a), sin(a));
    },
    oneOf = (s, odds) => {
      let q = rnd(s);
      for (const k in odds) if ((q -= odds[k]) < 0) return k;
      return Object.keys(odds)[0];
    };
  const HILLS = {
      // the steps of a chain lie close enough together for its top to be one long ridge
      pair: (s, r) => [
        [0, 0, r],
        [r * 0.6, 0, r * 0.78],
      ],
      tor: (s, r) => [[0, 0, r * 1.3]],
      ridge: (s, r) => row(4, r * 0.82, 0.74, (rnd(s) - 0.5) * 0.7),
      horns: (s, r) => row(5, r * 0.74, 0.78, 0.8 + rnd(s) * 0.12),
      range: (s, r) => {
        const b = 0.85 + rnd(s) * 0.15;
        return row(5 + Math.floor(rnd(s) * 3), r * 0.86, 0.74, (rnd(s) - 0.5) * 0.45, (i) => (i % 2 ? b : 1));
      },
    },
    WOODS = {
      clump: (s, r) => {
        const out = [[0, 0, r]];
        for (let i = 0; i < 3; i++)
          out.push([cos(i * 2.1) * r * 0.95, sin(i * 2.1) * r * 0.95, r * (0.6 + rnd(s) * 0.3)]);
        return out;
      },
      grove: (s, r) => [
        [0, 0, r * 0.8],
        [r * 0.7, 0, r * 0.6],
      ],
      belt: (s, r) =>
        row(5 + Math.floor(rnd(s) * 2), r * 0.8, 1, (rnd(s) - 0.5) * 0.7, () => 0.8 + rnd(s) * 0.4),
      great: (s, r) => {
        const out = [[0, 0, r * 1.25]];
        for (let i = 0; i < 6; i++)
          out.push([cos((i * TAU) / 6) * r * 1.35, sin((i * TAU) / 6) * r * 1.35, r * (0.6 + rnd(s) * 0.4)]);
        return out;
      },
    };
  const hill = (r0, form) => {
    let k = null;
    return (s, tries) => {
      k ||= form || oneOf(s, { pair: 0.3, tor: 0.2, ridge: 0.3, horns: 0.2 });
      return turned(s, HILLS[tries < 20 ? k : 'pair'](s, r0 + rnd(s) * 20));
    };
  };
  const wood = (big, form) => {
    let k = null;
    return (s, tries) => {
      k ||= form || oneOf(s, { clump: 0.35, belt: 0.35, great: big ? 0.3 : 0.15, grove: 0.15 });
      return turned(s, WOODS[tries < 20 ? k : 'clump'](s, 40 + rnd(s) * 14 + (big ? 12 : 0)));
    };
  };
  const lake = (s, r0) => {
      let r = r0;
      return (s) => [[0, 0, (r = Math.max(82, r * 0.96)) + rnd(s) * 24]];
    },
    pond = (s) => [[0, 0, 50 + rnd(s) * 22]];
  // One forest, hill or lake for each player, all in the same place as seen from their base, so no seat is favoured.
  // Water may be in the way of some: take the layout that fits most of them.
  function grow(s, a0, kind, shape) {
    const n = s.players.length,
      cx = s.w / 2,
      cy = s.h / 2;
    let best = [];
    for (let tries = 0; tries < 40 && best.length < n; tries++) {
      const turn = rnd(s),
        far = 0.13 + rnd(s) * 0.3,
        form = shape(s, tries),
        fits = [];
      for (let i = 0; i < n; i++) {
        const a = a0 + ((i + turn) * TAU) / n,
          bits = ground(
            form,
            cx + cos(a) * s.w * far,
            cy + sin(a) * s.h * far,
            cos((i * TAU) / n),
            sin((i * TAU) / n),
          );
        if (
          bits.every(
            ([u, v, r]) =>
              room(s, u, v, r, kind === 'lake', kind === 'hill') &&
              !fits.some((f) => within(f, u, v, r + (kind === 'lake' ? 74 : 22))),
          )
        )
          fits.push(bits);
      }
      if (fits.length > best.length) best = fits;
    }
    return best.flat();
  }
  // Something for one region: between two bases, halfway enough to belong to neither, or on somebody's own continent.
  function patch(s, a0, i, kind, shape) {
    const n = s.players.length;
    for (let tries = 0; tries < 40; tries++) {
      const a = a0 + ((i + (rnd(s) - 0.5) * (i % 1 ? 0.5 : 0.95)) * TAU) / n,
        far = 0.17 + rnd(s) * 0.29,
        form = shape(s, tries),
        bits = ground(form, s.w / 2 + cos(a) * s.w * far, s.h / 2 + sin(a) * s.h * far, 1, 0);
      if (bits.every(([u, v, r]) => room(s, u, v, r, kind === 'lake', kind === 'hill'))) return bits;
    }
    return [];
  }
  function makeRiver(s, a0) {
    const n = s.players.length,
      gapA = a0 + Math.PI / n,
      gapB = a0 + ((Math.floor(n / 2) + 0.5) * TAU) / n;
    const bases = s.structs.filter((b) => b.k === 'base');
    for (let tries = 0; tries < 60; tries++) {
      const end = (a) => [s.w / 2 + cos(a) * s.w * 0.75, s.h / 2 + sin(a) * s.h * 0.8];
      const j = () => (rnd(s) - 0.5) * 300,
        A = end(gapA),
        B = end(gapB);
      const pts = [
        A,
        [(A[0] * 2 + s.w / 2) / 3 + j(), (A[1] * 2 + s.h / 2) / 3 + j()],
        [s.w / 2 + j(), s.h / 2 + j()],
        [(B[0] * 2 + s.w / 2) / 3 + j(), (B[1] * 2 + s.h / 2) / 3 + j()],
        B,
      ];
      const out = [];
      for (let i = 0; i < pts.length - 1; i++) {
        const p = [pts[Math.max(0, i - 1)], pts[i], pts[i + 1], pts[Math.min(pts.length - 1, i + 2)]];
        for (let k = 0; k < 9; k++) {
          const u = k / 9;
          out.push(
            [0, 1].map((c) =>
              Math.round(
                0.5 *
                  (2 * p[1][c] +
                    (p[2][c] - p[0][c]) * u +
                    (2 * p[0][c] - 5 * p[1][c] + 4 * p[2][c] - p[3][c]) * u * u +
                    (3 * p[1][c] - p[0][c] - 3 * p[2][c] + p[3][c]) * u * u * u),
              ),
            ),
          );
        }
      }
      out.push(B.map(Math.round));
      s.river = out;
      if (bases.every((b) => riverDist(s, b.x, b.y) > RULES.gate.radius + RULES.river.width / 2 + 25)) return;
    }
    s.river = [];
  }
  // A river that runs all the way round the middle of the map
  function moat(s) {
    const N = 44,
      p = rnd(s) * TAU,
      q = rnd(s) * TAU,
      out = [];
    for (let i = 0; i <= N; i++) {
      const a = ((i % N) * TAU) / N,
        r = 1 + 0.05 * (cos(2 * a + p) + cos(3 * a + q));
      out.push([
        Math.round(s.w / 2 + cos(a) * r * s.w * 0.175),
        Math.round(s.h / 2 + sin(a) * r * s.h * 0.21),
      ]);
    }
    s.river = out;
  }
  function scatter(s, k, x, y, reach) {
    for (let i = 0; i < 90; i++) {
      const a = rnd(s) * TAU,
        r = (reach * i) / 90,
        px = x + cos(a) * r,
        py = y + sin(a) * r;
      if (
        !blockedAt(s, NOBODY, k, px, py) &&
        (!shores(s).length || shoreDist(s, px, py) > 62) &&
        s.structs.every((b) => hyp(b.x - px, b.y - py) > 165)
      )
        return addStruct(s, k, NOBODY, px, py);
    }
  }
  function addStruct(s, k, o, x, y) {
    const b = { id: s.next++, k, o, x, y, spawn: 0, capBy: NOBODY, cap: 0 };
    s.structs.push(b);
    return b;
  }
  function addWall(s, o, x1, y1, x2, y2) {
    const w = { id: s.next++, o, x1, y1, x2, y2, hp: RULES.wall.hp };
    s.walls.push(w);
    cache(s).walls = null;
    return w;
  }
  function addTroop(s, o, x, y) {
    [x, y] = ashore(s, x, y);
    const t = {
      id: s.next++,
      o,
      x,
      y,
      px: x,
      py: y,
      tx: x,
      ty: y,
      a: rnd(s) * TAU,
      moving: false,
      wp: null,
      wall: 0,
      wait: 0,
      best: 1e9,
      stuck: 0,
      run: 0,
      land: 0,
      high: 0,
      alert: 0,
      aid: null,
      raze: 0,
      dead: false,
    };
    s.troops.push(t);
    return t;
  }

  // ---- things players can do ---------------------------------------------------
  // Why a building cannot go here, or '' when it can.
  function blockedAt(s, pid, k, x, y) {
    const r = RULES[k].r;
    if (k === 'strike') return offMap(s, x, y) ? 'Off the map' : '';
    if (x < r + 16 || y < r + 16 || x > s.w - r - 16 || y > s.h - r - 16) return 'Off the map';
    if (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + r + 4) return 'Water';
    if (deep(s, x, y) || (shores(s).length && shoreDist(s, x, y) < r + 6)) return 'Water';
    if (within(s.woods, x, y, r - 6)) return 'Trees are in the way';
    for (const b of s.structs) {
      const d = hyp(b.x - x, b.y - y);
      if (d < RULES[b.k].r + r + 16) return 'Something is here';
      if (b.k === 'base' && !ally(s, b.o, pid) && d < RULES.gate.radius + r + 14)
        return 'Inside a rival gate';
    }
    for (const w of s.walls) if (segDist(x, y, w.x1, w.y1, w.x2, w.y2) < r + 9) return 'A wall is here';
    for (const t of s.troops)
      if (!ally(s, t.o, pid) && hyp(t.x - x, t.y - y) < r + 4) return 'Troops are here';
    return '';
  }
  function wallBlockedAt(s, pid, seg, also = []) {
    // `also`: walls about to be laid before this one
    const mx = (seg.x1 + seg.x2) / 2,
      my = (seg.y1 + seg.y2) / 2;
    if (
      Math.min(seg.x1, seg.x2, seg.y1, seg.y2) < 6 ||
      Math.max(seg.x1, seg.x2) > s.w - 6 ||
      Math.max(seg.y1, seg.y2) > s.h - 6
    )
      return 'Off the map';
    if (
      s.river.length &&
      Math.min(riverDist(s, mx, my), riverDist(s, seg.x1, seg.y1), riverDist(s, seg.x2, seg.y2)) <
        RULES.river.width / 2
    )
      return 'Water';
    if (deep(s, mx, my) || deep(s, seg.x1, seg.y1) || deep(s, seg.x2, seg.y2)) return 'Water';
    for (const b of s.structs) {
      const d = segDist(b.x, b.y, seg.x1, seg.y1, seg.x2, seg.y2);
      if (d < RULES[b.k].r + 9) return 'Something is here';
      if (b.k === 'base' && !ally(s, b.o, pid) && d < RULES.gate.radius + 14) return 'Inside a rival gate';
    }
    const mine = shrink(seg, 7);
    for (const l of [s.walls, also])
      for (const w of l)
        if (hyp((w.x1 + w.x2) / 2 - mx, (w.y1 + w.y2) / 2 - my) < 60 && segSeg(mine, shrink(w, 7)) < 9)
          return 'A wall is here';
    return '';
  }
  function place(s, pid, k, x, y) {
    const p = s.players[pid];
    if (!p.alive || !(p.inv[k] > 0) || k === 'wall' || blockedAt(s, pid, k, x, y)) return null;
    p.inv[k]--;
    if (k === 'strike') {
      const m = { id: s.next++, o: pid, x, y, at: s.t + RULES.strike.delay };
      s.bombs.push(m);
      emit(s, 'aim', { x, y, o: pid });
      return m;
    }
    const b = addStruct(s, k, pid, x, y);
    emit(s, 'build', { x, y, o: pid });
    return b;
  }
  function placeWall(s, pid, seg) {
    const p = s.players[pid];
    if (!p.alive || p.inv.wall < 1 || wallBlockedAt(s, pid, seg)) return null;
    p.inv.wall--;
    return addWall(s, pid, seg.x1, seg.y1, seg.x2, seg.y2);
  }
  const offMap = (s, x, y) => x < 0 || y < 0 || x > s.w || y > s.h;
  function structAt(s, x, y, pad = 12) {
    return s.structs.find((b) => hyp(b.x - x, b.y - y) < RULES[b.k].r + pad);
  }
  // Send troops somewhere. They fan out in a tidy disc around the spot, or a ring around a building.
  function order(s, pid, ids, x, y) {
    const set = ids instanceof Set ? ids : new Set(ids),
      b = structAt(s, x, y);
    if (b) {
      x = b.x;
      y = b.y;
    }
    const r0 = b ? RULES[b.k].r + 10 : 0;
    const list = s.troops
      .filter((t) => t.o === pid && set.has(t.id))
      .sort((p, q) => hyp(p.x - x, p.y - y) - hyp(q.x - x, q.y - y));
    list.forEach((t, i) => {
      const r = Math.sqrt(r0 * r0 + i * 58),
        a = i * 2.39996;
      t.tx = Math.max(8, Math.min(s.w - 8, x + cos(a) * r));
      t.ty = Math.max(8, Math.min(s.h - 8, y + sin(a) * r));
      [t.tx, t.ty] = ashore(s, t.tx, t.ty);
      t.moving = true;
      t.wp = null;
      t.best = 1e9;
      t.stuck = 0;
      t.wait = 0;
      route(s, t);
    });
    return { x, y, n: list.length };
  }
  function choose(s, pid, i) {
    const p = s.players[pid];
    if (!p.offer) return;
    const k = p.offer[i];
    p.inv[k] += k === 'wall' ? RULES.wallBundle : 1;
    p.offer = null;
  }
  // One door for every command, from a finger or from the network. Trust nothing that comes in.
  const num = (...v) => v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e5);
  function apply(s, pid, c) {
    if (!Array.isArray(c) || !s.players[pid]) return null;
    const [k, ...v] = c;
    if (k === 'go' && num(v[0], v[1]) && !offMap(s, v[0], v[1]))
      return order(
        s,
        pid,
        v[2] === '*' ? s.troops.filter((t) => t.o === pid).map((t) => t.id) : unpack(v[2]),
        v[0],
        v[1],
      );
    if (k === 'put' && (v[0] === 'barracks' || v[0] === 'castle' || v[0] === 'strike') && num(v[1], v[2]))
      return place(s, pid, v[0], v[1], v[2]);
    if (k === 'wall' && Array.isArray(v[0])) {
      for (const w of v[0].slice(0, 60))
        if (
          Array.isArray(w) &&
          w.length === 4 &&
          num(...w) &&
          hyp(w[2] - w[0], w[3] - w[1]) < RULES.wall.length * 1.1 &&
          hyp(w[2] - w[0], w[3] - w[1]) > 8
        )
          placeWall(s, pid, { x1: w[0], y1: w[1], x2: w[2], y2: w[3] });
      return true;
    }
    if (k === 'yield') return concede(s, pid);
    if (k === 'pick' && (v[0] === 0 || v[0] === 1)) return choose(s, pid, v[0]);
    return null;
  }
  // Troop ids as base-36 gaps: a few hundred fit in one small message.
  const pack = (ids) => {
    let p = 0;
    return [...ids]
      .sort((a, b) => a - b)
      .map((i) => {
        const d = i - p;
        p = i;
        return d.toString(36);
      })
      .join('.');
  };
  const unpack = (t) => {
    let p = 0;
    return typeof t === 'string'
      ? t
          .slice(0, 4000)
          .split('.')
          .map((x) => (p += parseInt(x, 36) || 0))
      : [];
  };
  // A short fingerprint of a state, to notice if two players ever drift apart.
  const KINDS = ['barracks', 'castle', 'wall', 'strike'];
  function mark(s) {
    let h = s.rng ^ s.n;
    const f = (v) => {
      h = Math.imul(h ^ Math.round(v * 1000), 16777619);
    };
    for (const t of s.troops) {
      f(t.x);
      f(t.y);
      f(t.o);
    }
    for (const w of s.walls) f(w.hp);
    for (const b of s.structs) {
      f(b.o);
      f(b.cap);
    }
    for (const d of s.drops) {
      f(d.x);
      f(d.cap);
    }
    for (const l of [s.woods, s.hills, s.bridges, s.coast, ...s.lakes])
      for (const c of l) for (const v of c) f(v);
    f(s.crown);
    for (const k of s.morrow || []) f(KINDS.indexOf(k));
    for (const p of s.players) {
      f(p.team);
      f(p.stand ? 1 : 0);
      f(p.rubble?.length || 0);
      f(p.siege || 0);
      f(p.spur);
      f(p.temper ? p.temper.charCodeAt(0) * 16 + p.temper.length : 0);
      f(p.grudge ?? -1);
      f(p.plans?.length || 0);
    }
    f(s.final ?? -1);
    f(s.siegeAt || 0);
    return h >>> 0;
  }

  const housing = (s, pid) => s.structs.reduce((n, b) => n + (b.o === pid ? RULES[b.k].houses || 0 : 0), 0);
  const troopCount = (s, pid) => s.troops.reduce((n, t) => n + (t.o === pid), 0);

  // ---- one step ----------------------------------------------------------------
  function step(s, dt) {
    if (s.over !== null) return;
    s.t += dt;
    s.n++;
    const day = Math.floor(s.t / RULES.daySeconds);
    if (day > s.day) {
      s.day = day;
      morning(s);
    }
    spawn(s, dt);
    gridTroops(s);
    move(s, dt);
    s.battle += dt;
    if (s.battle >= RULES.battleTick) {
      s.battle -= RULES.battleTick;
      gridTroops(s);
      battle(s);
      gridTroops(s);
      rally(s);
    }
    if (s.n % REST === 0) capture(s, dt * REST);
    if (s.over === null) {
      sieges(s);
      supply(s, dt);
      bombs(s);
      if (s.n % 30 === 0) fortunes(s);
    }
  }
  // Two things to choose between at dawn. Everyone gets the same two, and s.morrow holds the next day's so they can plan.
  function deal(s) {
    const pool = ['barracks', 'castle', 'wall'];
    pool.splice(Math.floor(rnd(s) * 3), 1);
    if (rnd(s) < 0.25) pool[Math.floor(rnd(s) * 2)] = 'strike';
    return pool;
  }
  function morning(s) {
    const pair = s.morrow || deal(s);
    s.morrow = deal(s); // nothing was announced before the first dawn, or in an older save
    if (!tale(s) || s.final !== null) crumble(s);
    for (const p of s.players)
      if (p.alive) {
        if (s.final === null) p.inv.wall += RULES.dailyWalls;
        p.offer = [...pair];
        if (p.stand) mendGate(s, p.id);
        if (p.mends && (s.final === null || tale(s))) mend(s, p); // or an endgame would never end
      }
    emit(s, 'day', { day: s.day });
  }
  // Walls out in the open last a few days. Those round a base of your side stand, until the endgame, when nothing stays walled in for long.
  const rings = (s, w) =>
    s.structs.some(
      (b) =>
        b.k === 'base' &&
        b.o >= 0 &&
        ally(s, b.o, w.o) &&
        hyp((w.x1 + w.x2) / 2 - b.x, (w.y1 + w.y2) / 2 - b.y) < RULES.gate.radius + 12,
    );
  function crumble(s) {
    for (const w of s.walls)
      if ((w.hp -= s.final !== null ? RULES.final.wear : rings(s, w) ? 0 : RULES.wall.wear) <= 0) {
        fell(s, w);
        emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o });
      }
    s.walls = s.walls.filter((w) => w.hp > 0);
    cache(s).walls = null;
  }
  // Whoever mends keeps the plan of every wall they lose, and has it back at dawn. Standing in the gap prevents it.
  const fell = (s, w) => {
    const p = s.players[w.o];
    if (p?.mends) (p.rubble ||= []).push([w.x1, w.y1, w.x2, w.y2]);
  };
  function mend(s, p) {
    let n = 0;
    for (const w of s.walls) if (w.o === p.id) w.hp = RULES.wall.hp;
    p.rubble = (p.rubble || []).filter(([x1, y1, x2, y2]) => {
      if (s.troops.some((t) => !ally(s, t.o, p.id) && segDist(t.x, t.y, x1, y1, x2, y2) < RULES.mend.clear))
        return true;
      if (!wallBlockedAt(s, p.id, { x1, y1, x2, y2 })) {
        addWall(s, p.id, x1, y1, x2, y2);
        n++;
      }
      return false;
    });
    if (n) emit(s, 'mend', { o: p.id, n });
  }
  const COUNT = new Int32Array(32),
    ROOM = new Int32Array(32); // by player, filled anew each time
  function spawn(s, dt) {
    const n = s.players.length,
      T = s.troops,
      count = COUNT,
      room = ROOM;
    for (let i = 0; i < n; i++) count[i] = room[i] = 0;
    for (let i = 0; i < T.length; i++) count[T[i].o]++;
    for (const b of s.structs) if (b.o >= 0) room[b.o] += RULES[b.k].houses || 0;
    for (const b of s.structs) {
      const R = RULES[b.k];
      if (b.o < 0 || !R.spawnHours || count[b.o] >= room[b.o] || b.capBy >= 0) continue; // with rivals at the door nobody gets in to join
      b.spawn += (dt / (R.spawnHours * HOUR)) * (s.players[b.o].pace || 1) * s.players[b.o].spur; // campaign rivals train to a pace, and whoever is behind in a duel is spurred on
      if (b.spawn >= 1) {
        b.spawn -= 1;
        count[b.o]++;
        const a = rnd(s) * TAU,
          r = R.r + 14 + rnd(s) * 18,
          t = addTroop(s, b.o, b.x + cos(a) * R.r * 0.6, b.y + sin(a) * R.r * 0.6);
        [t.tx, t.ty] = ashore(s, b.x + cos(a) * r, b.y + sin(a) * r);
        t.a = a;
        emit(s, 'spawn', { id: b.id });
      }
    }
  }
  function nearestOn(w, x, y) {
    const dx = w.x2 - w.x1,
      dy = w.y2 - w.y1,
      k = Math.max(0, Math.min(1, ((x - w.x1) * dx + (y - w.y1) * dy) / (dx * dx + dy * dy || 1)));
    return [w.x1 + dx * k, w.y1 + dy * k];
  }
  function wallInWay(s, t, nx, ny) {
    let hit = null,
      hd = RULES.wall.thick;
    for (const w of wallsNear(s, nx, ny))
      if (
        !(
          (nx < w.x1 - hd && nx < w.x2 - hd) ||
          (nx > w.x1 + hd && nx > w.x2 + hd) ||
          (ny < w.y1 - hd && ny < w.y2 - hd) ||
          (ny > w.y1 + hd && ny > w.y2 + hd)
        ) &&
        !ally(s, w.o, t.o)
      ) {
        const d = segDist(nx, ny, w.x1, w.y1, w.x2, w.y2);
        if (d < hd && d < segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2)) {
          hd = d;
          hit = w;
        }
      }
    return hit;
  }
  // Look a short way along a rival wall for an opening, so breaches and loose ends get used.
  function findGap(s, t, w, gx, gy) {
    const l = hyp(w.x2 - w.x1, w.y2 - w.y1) || 1,
      ux = (w.x2 - w.x1) / l,
      uy = (w.y2 - w.y1) / l;
    let nx = -uy,
      ny = ux;
    if (nx * (gx - t.x) + ny * (gy - t.y) < 0) {
      nx = -nx;
      ny = -ny;
    }
    const foes = s.walls.filter((v) => !ally(s, v.o, t.o) && hyp(v.x1 - t.x, v.y1 - t.y) < 190);
    const open = (a, b, c, d) => !foes.some((v) => cross(a, b, c, d, v));
    for (let k = 1; k <= 7; k++)
      for (const g of rnd(s) < 0.5 ? [1, -1] : [-1, 1]) {
        const qx = t.x + ux * g * k * 14 - nx * 5,
          qy = t.y + uy * g * k * 14 - ny * 5;
        const ex = qx + nx * 36,
          ey = qy + ny * 36;
        // It must lead somewhere: beside a round gate, "past the end" is still outside.
        const gd = hyp(gx - ex, gy - ey) || 1,
          far = Math.min(80, gd);
        if (!open(ex, ey, ex + ((gx - ex) / gd) * far, ey + ((gy - ey) / gd) * far)) continue;
        if (deep(s, qx, qy) || deep(s, ex, ey)) continue;
        if (
          open(t.x, t.y, qx, qy) &&
          open(qx, qy, ex, ey) &&
          open(qx + ux * 9, qy + uy * 9, ex + ux * 9, ey + uy * 9) &&
          open(qx - ux * 9, qy - uy * 9, ex - ux * 9, ey - uy * 9)
        )
          return [
            [qx, qy],
            [ex, ey],
          ];
      }
    return null;
  }
  const REST = 3; // steps between two thoughts of those who have nothing to do, and between two looks at the takeovers
  const SLIDE = [
    [0.7, 0.7],
    [0.7, -0.7],
    [0, 1],
    [0, -1],
  ];
  // Which way the neighbours of the troop at place `me` push, into PUSH. False when there are none. The order of a sum decides its last digit, and
  // every browser and every older version must agree on it: by square, column by column, then as in s.troops.
  const NEAR = new Int32Array(4096),
    PUSH = new Float64Array(2); // NEAR: whoever stands within arm's reach
  function jostle(g, me, t, jumped) {
    const { x: X, y: Y, cell, reach } = g,
      x = X[me],
      y = Y[me],
      first = jumped ? g.head : g.close,
      next = jumped ? g.next : g.link,
      size = jumped ? TC : FC,
      wide = jumped ? TC : reach,
      rows = jumped ? g.rows : g.closeRows,
      cols = jumped ? g.cols : g.closeCols;
    let m = 0,
      sx = 0,
      sy = 0;
    const i1 = Math.min(cols - 1, Math.floor((x + wide) / size)),
      j0 = Math.max(0, Math.floor((y - wide) / size)),
      j1 = Math.min(rows - 1, Math.floor((y + wide) / size));
    for (let i = Math.max(0, Math.floor((x - wide) / size)); i <= i1; i++)
      for (let j = j0; j <= j1; j++)
        for (let q = first[i * rows + j]; q >= 0; q = next[q]) {
          const dx = x - X[q],
            dy = y - Y[q];
          if (dx * dx + dy * dy >= 144 || q === me || m >= 4096) continue;
          let k = m++;
          while (k > 0 && (cell[NEAR[k - 1]] - cell[q] || NEAR[k - 1] - q) > 0) {
            NEAR[k] = NEAR[k - 1];
            k--;
          }
          NEAR[k] = q;
        }
    if (!m) return false;
    for (let k = 0; k < m; k++) {
      const r = NEAR[k],
        dx = x - X[r],
        dy = y - Y[r],
        q = dx * dx + dy * dy,
        d = Math.sqrt(q) || 0.1,
        f = (12 - d) / 12;
      sx += (q ? dx / d : cos(t.id)) * f;
      sy += (q ? dy / d : sin(t.id)) * f;
    }
    PUSH[0] = sx;
    PUSH[1] = sy;
    return true;
  }
  const dry = (g, size, x, y) => {
    const i = Math.floor(x / size),
      j = Math.floor(y / size);
    return i >= 0 && j >= 0 && i < g.cols && j < g.rows && g.cells[i * g.rows + j] === 1;
  }; // surely: a square that has been looked at, with no water in it
  function move(s, dt) {
    const T = RULES.troop,
      g = cache(s).troops,
      { x: X, y: Y } = g,
      all = s.troops,
      count = all.length;
    gridClose(g);
    // Asked for everyone in every step, and nearly always answered by the square they stand in, so look there before calling anything.
    const land = lay(s),
      lies = land.cells,
      lx = land.cols,
      ly = land.rows,
      river = s.river.length > 0 ? banks(s) : null,
      water = s.coast.length || s.lakes.length ? chart(s) : null,
      fence = wallGrid(s);
    // How far apart two can have been when the squares were filled and still be within 12 now: nobody goes further in a step than this.
    // Whatever makes troops faster belongs in here, or now and then one is overlooked, too rarely for test/same.js to notice.
    g.reach =
      12.1 +
      (T.speed *
        Math.max(1, T.wade, s.wade || 0) *
        Math.max(1, RULES.supply.rushSpeed) *
        Math.max(1, RULES.hill.up, RULES.hill.down) +
        34) *
        dt *
        1.01;
    const widest = Math.max(...RULES.hill.rings);
    let jumped = false; // jumped: somebody was put back ashore, which is further, so look wider from then on
    for (let me = 0; me < count; me++) {
      const t = all[me],
        li = Math.floor(t.x / SC),
        lj = Math.floor(t.y / SC),
        at = li < 0 || lj < 0 || li >= lx || lj >= ly ? -1 : li * ly + lj;
      if (
        !t.moving &&
        (s.n + t.id) % REST &&
        t.x === t.px &&
        t.y === t.py &&
        !t.alert &&
        !t.aid &&
        !t.raze &&
        !(t.wait > 0) &&
        at >= 0 &&
        !lies[at]
      )
        continue; // standing about on plain ground in peace: a look round ten times a second is plenty
      if (
        t.moving &&
        !t.wp &&
        !t.wall &&
        !(t.wait > 0) &&
        (s.n + t.id) % 45 === 0 &&
        !(river && inWater(s, t.x, t.y))
      )
        route(s, t); // put off their way by a wall or a fight
      t.px = t.x;
      t.py = t.y;
      t.wall = 0;
      if (t.wait > 0) t.wait -= dt;
      AT = at;
      const lie = at < 0 ? 3 : lies[at],
        slope = lie & 2 ? reaching(s, s.hills, 'onHills', widest) : NONE;
      t.land = lie & 1 && within(reaching(s, s.woods, 'inWoods', 1), t.x, t.y) ? WOOD : 0;
      t.high = lie & 2 ? height(s, t.x, t.y, slope) : 0;
      // Idle troops look further afield, but only a few times a second.
      const foe = nearestEnemy(s, t, t.moving || (!t.alert && (s.n + t.id) % 6) ? T.contact : T.sight);
      if (!t.moving) t.alert = foe ? 1 : 0;
      const ex = foe ? foe.x - t.x : 0,
        ey = foe ? foe.y - t.y : 0,
        fd = foe ? Math.sqrt(ex * ex + ey * ey) : 1e9;
      let gx = t.tx,
        gy = t.ty,
        go = t.moving;
      const bank = !go && (t.aid ? t.aid[2] > 0 : !!foe); // bank: stay out of the river, even if pushed
      let swing = 0,
        fx = 0,
        fy = 0; // how far they may turn in this step, and to face what
      if (fd < T.contact) {
        // turn to face them, which takes a moment
        go = false;
        swing = T.turn * dt;
        fx = ex;
        fy = ey;
      } else if (!t.moving) {
        if (
          foe &&
          hyp(foe.x - t.tx, foe.y - t.ty) < (t.aid ? T.help : T.leash) &&
          dryWay(s, t.x, t.y, foe.x, foe.y)
        ) {
          gx = foe.x;
          gy = foe.y;
          go = true;
        } else if (t.aid) {
          gx = t.aid[0];
          gy = t.aid[1];
          go = true;
        } else if (t.raze && wallGrid(s).byId.has(t.raze)) {
          const w = wallGrid(s).byId.get(t.raze);
          [gx, gy] = nearestOn(w, t.x, t.y);
          go = hyp(gx - t.x, gy - t.y) > 13;
        } else {
          const u = gx - t.x,
            v = gy - t.y;
          go = Math.sqrt(u * u + v * v) > 14;
        }
      } else if (t.wp) {
        if (hyp(t.wp[0][0] - t.x, t.wp[0][1] - t.y) < (t.wp[0][2] || 5)) {
          t.wp.length > 1 ? t.wp.shift() : (t.wp = null);
          t.best = 1e9;
          t.stuck = 0;
        }
        if (t.wp) {
          gx = t.wp[0][0];
          gy = t.wp[0][1];
        }
      }
      let vx = 0,
        vy = 0;
      if (!go && fd >= T.contact) t.run = 0;
      if (go) {
        const u = gx - t.x,
          w = gy - t.y,
          d = Math.sqrt(u * u + w * w);
        if (t.moving && !t.wp && d < 4) {
          t.moving = false;
        } else if (d > 0.01) {
          const wet = river !== null && !dry(river, RC, t.x, t.y) && inWater(s, t.x, t.y),
            H = RULES.hill,
            up = t.high ? climb(s, t.x, t.y, (gx - t.x) / d, (gy - t.y) / d, slope) : 0,
            v =
              T.speed *
              (up > 0 ? 1 + up * (H.up - 1) : 1 - up * (H.down - 1)) *
              (wet ? s.wade || T.wade : 1) *
              (s.players[t.o].rush > s.t ? RULES.supply.rushSpeed : 1),
            m = Math.min(v * dt, d);
          t.run = Math.min(RULES.charge.run * RULES.charge.clashes, (t.run || 0) + m);
          vx = ((gx - t.x) / d) * m;
          vy = ((gy - t.y) / d) * m;
          swing = (t.moving ? 9 : T.turn) * dt;
          fx = vx;
          fy = vy;
        }
        if (t.moving) {
          if (d < t.best - 0.5) {
            t.best = d;
            t.stuck = 0;
          } else t.stuck += dt;
          if (t.stuck > 1.2 && !t.wp && d < 70) {
            t.moving = false;
            t.tx = t.x;
            t.ty = t.y;
          }
          if (t.stuck > 3 && t.wp) {
            t.wp = null;
            t.stuck = 0;
            t.best = 1e9;
          }
        }
      }
      if (swing) {
        let da = bearing(fy, fx) - t.a;
        da -= TAU * Math.round(da / TAU);
        t.a += Math.max(-swing, Math.min(swing, da));
      }
      // Personal space.
      let sx = 0,
        sy = 0;
      if (jostle(g, me, t, jumped)) {
        sx = PUSH[0];
        sy = PUSH[1];
      }
      const sl = Math.sqrt(sx * sx + sy * sy);
      if (sl > 1) {
        sx /= sl;
        sy /= sl;
      }
      if (sl > 0.12) {
        vx += sx * 34 * dt;
        vy += sy * 34 * dt;
      }
      if (!vx && !vy) continue;
      let nx = Math.max(6, Math.min(s.w - 6, t.x + vx)),
        ny = Math.max(6, Math.min(s.h - 6, t.y + vy));
      if (water && !dry(water, SC, nx, ny) && deep(s, nx, ny)) {
        // slide along the shore
        let ok = false;
        for (const [c, q] of SLIDE) {
          const x = t.x + vx * c - vy * q,
            y = t.y + vx * q + vy * c;
          if (x > 6 && y > 6 && x < s.w - 6 && y < s.h - 6 && !deep(s, x, y)) {
            nx = x;
            ny = y;
            ok = true;
            break;
          }
        }
        if (!ok) {
          if (deep(s, t.x, t.y)) {
            [t.x, t.y] = ashore(s, t.x, t.y);
            X[me] = t.x;
            Y[me] = t.y;
            jumped = true;
            g.reach = 1e9;
          }
          continue;
        }
      }
      if (bank && river && inWater(s, nx, ny) && !inWater(s, t.x, t.y)) {
        t.run = 0;
        continue;
      }
      const wi = Math.floor(nx / WC),
        wj = Math.floor(ny / WC),
        w =
          wi >= 0 &&
          wj >= 0 &&
          wi < fence.cols &&
          wj < fence.rows &&
          !fence.cells[wi * fence.rows + wj].length
            ? null
            : wallInWay(s, t, nx, ny);
      if (!w) {
        t.x = X[me] = nx;
        t.y = Y[me] = ny;
        continue;
      }
      if (!go) continue;
      if (t.moving && t.wait <= 0) {
        t.wait = 1.6;
        t.wp = findGap(s, t, w, t.tx, t.ty);
      }
      if (!t.wp) {
        t.wall = w.id;
        t.stuck = 0;
        t.run = 0;
      }
    }
  }
  // Tricks a player may have, in the campaign only (`trait` and GIFTS in campaign.js): `drill` shortens the run-up of a charge, `hauls` walks a wagon home twice as fast. `quick` and `mends` are above.
  const charging = (s, t) =>
    t.run >=
    RULES.charge.run *
      (s.players[t.o].drill ? 0.6 : 1) *
      (s.players[t.o].rush > s.t ? RULES.supply.rushRun : 1);
  // Idle troops look after their own, and their teammates': whoever stands closest goes to meet rivals who are at a building,
  // a wall or a fight nearby, and walks back to their post when it is over. With no trouble about, they
  // pull down rival walls within reach. Rivals wading across are met on the bank, where an extra die still counts:
  // nobody goes in after them unless they have stopped there. Orders always come first.
  function rally(s) {
    const T = RULES.troop,
      all = s.troops,
      P = s.players,
      spots = P.map(() => null); // spots: where a player is busy taking a building or opening a crate
    const spot = (o, x, y, r) => {
      if (o >= 0) (spots[o] ||= []).push(x, y, r);
    };
    for (const b of s.structs) spot(b.capBy, b.x, b.y, RULES[b.k].attackRadius);
    for (const d of s.drops) spot(d.capBy, d.x, d.y, ringOf(d));
    const idle = P.map(() => []),
      foes = P.map(() => []);
    for (let i = 0; i < all.length; i++) {
      const t = all[i];
      t.aid = null;
      if (!t.moving) idle[t.o].push(t);
    }
    const byId = wallGrid(s).byId;
    const posts = [];
    for (const b of s.structs)
      if (b.o >= 0) {
        const r = RULES[b.k].attackRadius + 40;
        posts.push(b.x, b.y, r * r, team(s, b.o));
      }
    for (let j = 0; j < all.length; j++) {
      const e = all[j],
        ex = e.x,
        ey = e.y;
      let upset = 0;
      const et = P[e.o].team;
      const bar = barred(s, e),
        w = (e.wall && byId.get(e.wall)) || (!e.moving && e.raze && byId.get(e.raze)) || bar;
      if (w && (e.wall || w === bar || segDist(ex, ey, w.x1, w.y1, w.x2, w.y2) < 17))
        upset |= 1 << team(s, w.o);
      for (let i = 0; i < posts.length; i += 4) {
        const u = posts[i] - ex,
          v = posts[i + 1] - ey;
        if (u * u + v * v < posts[i + 2] && posts[i + 3] !== et) upset |= 1 << posts[i + 3];
      }
      const n = nearestEnemy(s, e, T.contact * 1.5);
      if (n) upset |= 1 << P[n.o].team;
      if (upset) for (const p of P) if (upset & (1 << p.team)) foes[p.id].push(e);
    }
    for (const p of P) {
      const walls = s.walls.filter((w) => !ally(s, w.o, p.id)),
        mine = idle[p.id],
        F = foes[p.id];
      if (!F.length && !walls.length) {
        for (const t of mine) t.raze = 0;
        continue;
      }
      const at = spots[p.id],
        free = !at
          ? mine
          : mine.filter((t) => {
              for (let i = 0; i < at.length; i += 3)
                if (hyp(at[i] - t.x, at[i + 1] - t.y) < at[i + 2]) {
                  t.raze = 0;
                  return false;
                }
              return true;
            });
      if (F.length && free.length) help(s, free, F);
      if (walls.length) {
        let W = FLAT;
        if (W.length < walls.length * 2) W = FLAT = new Float64Array(walls.length * 4);
        for (let i = 0; i < walls.length; i++) {
          W[i * 2] = walls[i].x1;
          W[i * 2 + 1] = walls[i].y1;
        }
      }
      for (const t of free)
        if (t.aid) t.raze = 0;
        else if (!(t.raze && byId.has(t.raze))) t.raze = walls.length ? razing(s, t, walls) : 0;
    }
  }
  let FLAT = new Float64Array(1024),
    SPARE = new Float64Array(1024); // one end of every rival wall, and where the idle are and belong: as plain numbers, which are quicker to go through
  // Send the idle troops nearest to each rival in `foes`, `helpers` at most
  function help(s, spare, foes) {
    // in this order, so that of two as near the first goes
    const T = RULES.troop,
      H = T.help * T.help,
      n = spare.length;
    let left = n;
    if (SPARE.length < n * 4) SPARE = new Float64Array(n * 8);
    const S = SPARE;
    for (let i = 0; i < n; i++) {
      const t = spare[i],
        k = i * 4;
      S[k] = t.x;
      S[k + 1] = t.y;
      S[k + 2] = t.tx;
      S[k + 3] = t.ty;
    }
    for (const e of foes) {
      if (!left) return;
      const ex = e.x,
        ey = e.y,
        crossing = +(inWater(s, ex, ey) && (e.moving || hyp(e.tx - ex, e.ty - ey) > 14));
      for (let k = 0; k < T.helpers; k++) {
        let best = -1,
          bd = 1e18;
        for (let i = 0; i < n * 4; i += 4) {
          const u = S[i] - ex,
            v = S[i + 1] - ey,
            d = u * u + v * v;
          if (!(d < bd)) continue;
          const a = S[i + 2] - ex,
            b = S[i + 3] - ey;
          if (a * a + b * b < H && dryWay(s, S[i], S[i + 1], ex, ey)) {
            bd = d;
            best = i;
          }
        }
        if (best < 0) break;
        spare[best >> 2].aid = [ex, ey, crossing];
        S[best] = 1e12;
        left--; // out of anyone's reach
      }
    }
  }
  // The wall nearest to where somebody stands, as long as it is near their post. 0 when there is none
  function razing(s, t, walls) {
    const T = RULES.troop,
      W = FLAT,
      tx = t.tx,
      ty = t.ty,
      far = T.raze + 45;
    let d = T.raze,
      id = 0;
    for (let i = 0; i < walls.length; i++) {
      const u = W[i * 2] - tx,
        v = W[i * 2 + 1] - ty;
      if (u >= far || u <= -far || v >= far || v <= -far) continue;
      const w = walls[i];
      if (segDist(tx, ty, w.x1, w.y1, w.x2, w.y2) >= T.raze) continue;
      const q = segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2);
      if (q < d && dryWay(s, t.x, t.y, (w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2)) {
        d = q;
        id = w.id;
      }
    }
    return id;
  }
  // The wall in the way of the wagon this troop is walking home, if there is one
  const barred = (s, t) => {
    if (t.moving) return null;
    const d = s.drops.find(
        (d) => d.bar && d.capBy >= 0 && ally(s, d.capBy, t.o) && hyp(d.x - t.x, d.y - t.y) < ringOf(d),
      ),
      w = d && wallGrid(s).byId.get(d.bar);
    return w && !ally(s, w.o, t.o) ? w : null;
  };
  const inCastle = (s, t) =>
    s.structs.some(
      (b) => b.k === 'castle' && ally(s, b.o, t.o) && hyp(b.x - t.x, b.y - t.y) < RULES.castle.aura,
    );
  function battle(s) {
    const seen = new Set(),
      wg = wallGrid(s);
    let broke = false,
      died = false;
    for (const t of s.troops) {
      if (t.dead) continue;
      const e = nearestEnemy(s, t, RULES.troop.contact);
      if (e) {
        const k = Math.min(t.id, e.id) * 1e7 + Math.max(t.id, e.id);
        if (seen.has(k)) continue;
        seen.add(k);
        // Risk dice: high roll wins. A castle, higher ground, a charge, a flank and a last stand each earn a second die, and the best one counts. In the water nothing does.
        // On a tie whoever has two or more of those wins, if the other has fewer; failing that, a flank; failing that, the side holding its ground, unless it is being charged; if both or neither are, nothing happens.
        const d = hyp(e.x - t.x, e.y - t.y) || 1,
          ux = (e.x - t.x) / d,
          uy = (e.y - t.y) / d;
        const back = (v, side) => (cos(v.a) * ux + sin(v.a) * uy) * side < RULES.flank.side,
          ct = charging(s, t),
          ce = charging(s, e),
          ft = back(e, -1),
          fe = back(t, 1);
        const why = (u, v, edge) =>
          inWater(s, u.x, u.y) ? 0 : edge + ((u.high || 0) > (v.high || 0)) + inCastle(s, u) + atBay(s, u); // how many reasons for an extra die
        const roll = (n) => {
          let r = d6(s);
          for (; n > 0; n--) r = Math.max(r, d6(s));
          return r;
        };
        const wt = why(t, e, ct + ft),
          we = why(e, t, ce + fe),
          ta = Math.min(RULES.mostDice - 1, wt),
          eb = Math.min(RULES.mostDice - 1, we),
          a = roll(ta),
          b = roll(eb);
        for (const u of [t, e]) u.run = Math.max(0, u.run - RULES.charge.run);
        const trump = a === b && wt !== we && Math.max(wt, we) > 1;
        const dead =
          a > b
            ? e
            : b > a
              ? t
              : trump
                ? wt > we
                  ? e
                  : t
                : ft !== fe
                  ? ft
                    ? e
                    : t
                  : ct || ce || t.moving === e.moving
                    ? null
                    : t.moving
                      ? t
                      : e;
        emit(s, 'duel', {
          x: (t.x + e.x) / 2,
          y: (t.y + e.y) / 2,
          a: [t.o, a, ta, t.id],
          b: [e.o, b, eb, e.id],
          ux,
          uy,
          w: dead ? (dead === t ? 1 : 0) : -1,
          trump,
        });
        if (dead) {
          const win = dead === t ? e : t;
          dead.dead = died = true;
          s.players[win.o].kills++;
          s.players[dead.o].lost++;
          emit(s, 'die', { x: dead.x, y: dead.y, o: dead.o });
        }
        continue;
      }
      let w = t.wall && wg.byId.get(t.wall);
      if (!w && !t.moving)
        w =
          wallsNear(s, t.x, t.y).find(
            (v) => !ally(s, v.o, t.o) && segDist(t.x, t.y, v.x1, v.y1, v.x2, v.y2) < 17,
          ) || barred(s, t);
      if (w && w.hp > 0 && (t.moving || (Math.floor(s.n / 15) + t.id) % RULES.troop.slack === 0)) {
        w.hp -= sieging(s, t.o) ? RULES.final.raze : 1;
        emit(s, 'hit', { x: t.x, y: t.y, o: w.o, id: w.id, by: t.id });
        if (w.hp <= 0) {
          broke = true;
          fell(s, w);
          emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o });
        }
      }
    }
    if (died) s.troops = s.troops.filter((t) => !t.dead);
    if (broke) {
      s.walls = s.walls.filter((w) => w.hp > 0);
      cache(s).walls = null;
    }
  }
  function capture(s, dt) {
    let g = cache(s).troops; // filled before the troops moved, or after the last fight, and kept up with since
    for (const b of s.structs) {
      const R = RULES[b.k],
        near = s.players.map(() => 0),
        us = team(s, b.o),
        r = R.attackRadius,
        { x: bx, y: by } = b;
      const far = r + g.reach,
        i1 = Math.min(g.cols - 1, Math.floor((bx + far) / TC)),
        j0 = Math.max(0, Math.floor((by - far) / TC)),
        j1 = Math.min(g.rows - 1, Math.floor((by + far) / TC)),
        mine = us < 0 ? 0 : 1 << us;
      for (let i = Math.max(0, Math.floor((bx - far) / TC)); i <= i1; i++)
        for (let j = j0; j <= j1; j++) {
          const k = i * g.rows + j;
          if (!(g.sides[k] & ~mine)) continue;
          for (let q = g.head[k]; q >= 0; q = g.next[q]) {
            const dx = g.x[q] - bx,
              dy = g.y[q] - by;
            if (dx < r && dx > -r && dy < r && dy > -r) {
              const o = s.troops[q].o;
              if (s.players[o].team !== us && hyp(dx, dy) < r) near[o]++;
            }
          }
        }
      // The clock only runs while the same colour has someone alive in the radius. A teammate who is there carries on; otherwise start over.
      if (b.capBy >= 0 && !near[b.capBy]) {
        b.capBy = near.findIndex((n, i) => n && ally(s, i, b.capBy));
        if (b.capBy < 0) b.cap = 0;
      }
      if (b.capBy < 0) {
        const m = Math.max(...near);
        if (m > 0) {
          b.capBy = near.indexOf(m);
          b.cap = 0;
        }
      }
      if (b.capBy < 0) continue;
      b.cap += (dt / (R.captureHours * HOUR)) * (s.final !== null ? RULES.final.capture : 1);
      if (b.cap < 1) continue;
      const was = b.o,
        now = b.capBy;
      b.o = now;
      b.capBy = NOBODY;
      b.cap = 0;
      b.spawn = 0;
      s.players[now].taken++;
      const prize = was >= 0 && was === s.crown ? RULES.crown[b.k] : 0;
      for (let i = 0; i < prize; i++) {
        const a = i * 2.39996,
          r = R.r + 12 + Math.sqrt(i) * 9;
        addTroop(
          s,
          now,
          Math.max(8, Math.min(s.w - 8, b.x + cos(a) * r)),
          Math.max(8, Math.min(s.h - 8, b.y + sin(a) * r)),
        );
      }
      if (prize) g = gridTroops(s);
      emit(s, 'take', { id: b.id, x: b.x, y: b.y, o: now, was, b: b.k, prize });
      if (b.k === 'base' && was >= 0 && !s.structs.some((q) => q.k === 'base' && q.o === was))
        return knockOut(s, was, now, b);
    }
  }
  // ---- the crown and the last stand ---------------------------------------------
  const atBay = (s, t) =>
    !!s.players[t.o].stand &&
    s.structs.some((b) => b.k === 'base' && b.o === t.o && hyp(b.x - t.x, b.y - t.y) < RULES.stand.aura);
  function fortunes(s) {
    if (s.scripted) return; // the tutorial hands these out itself
    const might = s.players.map((p) => (p.alive ? strength(s, p.id) : 0)),
      top = Math.max(...might),
      C = RULES.crown,
      S = RULES.stand;
    const sides = new Set(s.players.filter((p) => p.alive).map((p) => p.team)).size,
      F = RULES.final;
    if (
      F.on &&
      s.final === null &&
      !tale(s) &&
      sides > 1 &&
      s.t >= (sides === 2 ? F.from : F.late) * RULES.daySeconds
    ) {
      s.final = s.t;
      s.siegeAt = s.t + F.first;
      emit(s, 'final', {});
    }
    for (const p of s.players)
      if (p.siege && !sieging(s, p.id)) {
        p.siege = 0;
        if (p.alive) emit(s, 'spent', { o: p.id });
      }
    const o = might.indexOf(top),
      against = (o) => Math.max(...might.filter((_, i) => !ally(s, i, o))),
      next = against(o),
      duel = sides === 2 && s.players.length === 2 && !tale(s),
      many = sides > 2 || duel;
    const now =
      !C.on || !many || s.t < C.from ? NOBODY : top >= next * (o === s.crown ? C.keep : C.lead) ? o : NOBODY;
    if (now !== s.crown) {
      const was = s.crown;
      s.crown = now;
      emit(s, 'crown', { o: now, was });
    }
    for (const p of s.players)
      p.spur =
        duel && p.alive && RULES.behind.on ? Math.min(RULES.behind.most, top / Math.max(1, might[p.id])) : 1;
    for (const p of s.players) {
      const top = against(p.id); // a strong teammate does not make you outnumbered
      const last =
        p.alive && S.on && s.structs.reduce((n, b) => n + (b.k === 'base' && b.o === p.id), 0) === 1;
      if (!last || might[p.id] >= top * S.until) p.stood = 0;
      const v =
        last &&
        might[p.id] < top * (p.stand ? S.until : S.under) &&
        (!p.stood || s.t - p.stood < S.days * RULES.daySeconds);
      if (v !== !!p.stand) {
        p.stand = v;
        if (v) p.stood = s.t;
        const b = s.structs.find((q) => q.k === 'base' && q.o === p.id);
        if (p.alive) emit(s, 'stand', { o: p.id, on: v, x: b.x, y: b.y });
      }
    }
  }
  function mendGate(s, o) {
    const b = s.structs.find((q) => q.k === 'base' && q.o === o),
      G = RULES.gate;
    if (!b) return;
    for (let k = 0; k < G.segments; k++) {
      const p = (k * TAU) / G.segments,
        q = ((k + 1) * TAU) / G.segments,
        w = {
          x1: b.x + cos(p) * G.radius,
          y1: b.y + sin(p) * G.radius,
          x2: b.x + cos(q) * G.radius,
          y2: b.y + sin(q) * G.radius,
        };
      const old = s.walls.find(
        (v) => v.o === o && hyp((v.x1 + v.x2 - w.x1 - w.x2) / 2, (v.y1 + v.y2 - w.y1 - w.y2) / 2) < 6,
      );
      if (old) old.hp = RULES.wall.hp;
      else if (
        !wallBlockedAt(s, o, w) &&
        !s.troops.some((t) => !ally(s, t.o, o) && segDist(t.x, t.y, w.x1, w.y1, w.x2, w.y2) < 16)
      )
        addWall(s, o, w.x1, w.y1, w.x2, w.y2);
    }
  }
  // ---- the endgame ---------------------------------------------------------------
  const sieging = (s, o) => o >= 0 && s.players[o].siege > s.t;
  const ringOf = (d) => (d.k === 'siege' ? RULES.final.r : RULES.supply.r); // how near you must be to open a crate
  function sieges(s) {
    const F = RULES.final,
      D = RULES.daySeconds;
    if (s.final === null || s.scripted || s.t < s.siegeAt - F.fall) return;
    if (!s.drops.some((d) => d.k === 'siege')) {
      // the last one may still be lying there
      const spot = fairSpot(s);
      if (!spot) {
        s.siegeAt += 2;
        return;
      }
      s.drops.push({
        id: s.next++,
        k: 'siege',
        x: spot[0],
        y: spot[1],
        at: s.siegeAt,
        capBy: NOBODY,
        cap: 0,
      });
      emit(s, 'drop', { x: spot[0], y: spot[1], kind: 'siege' });
    }
    s.siegeAt = Math.ceil((s.siegeAt + D / 2) / D) * D; // the first dawn that is at least half a day later
  }
  // Open ground that every side reaches in about the same time, as near the middle as can be.
  // A river between them may be the only fair place, and it is shallow. Walls are only in the way if there is a choice.
  function fairSpot(s) {
    const F = RULES.final,
      homes = [...new Set(s.players.filter((p) => p.alive).map((p) => p.team))].map((t) =>
        s.structs.filter((b) => b.k === 'base' && b.o >= 0 && team(s, b.o) === t),
      );
    const edge = F.r + 20,
      lead = (f) => Math.min(...homes[0].map(f)) - Math.min(...homes[1].map(f)); // how much further the first side has to go
    const wet = (x, y) => (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + 30 ? 60 : 0),
      lake = deep(s, s.w / 2, s.h / 2),
      middle = (x, y) => (lake ? 0 : 0.1 * hyp(x - s.w / 2, y - s.h / 2)),
      tries = lake ? 640 : shores(s).length ? 480 : 160; // with water about, little ground is fair, so look harder
    const apart = (f) => {
      const d = homes.map((h) => Math.min(...h.map(f)));
      return Math.max(...d) - Math.min(...d);
    }; // with more than two sides: how much further the last has to go than the first
    for (const strict of [true, false]) {
      const all = [];
      for (let i = 0; i < tries; i++) {
        const x = Math.round(edge + rnd(s) * (s.w - 2 * edge)),
          y = Math.round(edge + rnd(s) * (s.h - 2 * edge));
        if (
          within(s.woods, x, y, 30) ||
          deep(s, x, y) ||
          (shores(s).length && shoreDist(s, x, y) < (lake ? 45 : 70))
        )
          continue;
        if (
          s.structs.some((b) => hyp(b.x - x, b.y - y) < (b.k === 'base' ? RULES.gate.radius + F.r : 80)) ||
          s.drops.some((d) => hyp(d.x - x, d.y - y) < F.r + 80)
        )
          continue;
        if (strict && s.walls.some((w) => segDist(x, y, w.x1, w.y1, w.x2, w.y2) < 45)) continue;
        all.push([(homes.length > 2 ? apart : lead)((b) => hyp(b.x - x, b.y - y)), x, y]);
      }
      all.sort((a, b) => a[0] - b[0]);
      if (homes.length > 2) {
        // the fairest by eye, then by walking
        let best = null,
          score = 1e8;
        for (const [, x, y] of all.slice(0, 20)) {
          const q = apart((b) => quickest(s, b.x, b.y, x, y).cost) + wet(x, y) + middle(x, y);
          if (q < score) {
            score = q;
            best = [x, y];
          }
        }
        if (best) return best;
        continue;
      }
      // By eye they now run from one side to the other. Walking them, round lakes and over bridges, shifts where the middle is, so halve the list until it is found.
      const walk = (i) => (all[i][3] ??= lead((b) => quickest(s, b.x, b.y, all[i][1], all[i][2]).cost));
      let lo = 0,
        hi = all.length;
      while (hi - lo > 16) {
        const m = (lo + hi) >> 1;
        if (walk(m) < 0) lo = m - 2;
        else hi = m + 2;
      }
      let best = null,
        score = 1e8;
      for (let i = Math.max(0, lo - 4); i < Math.min(all.length, hi + 4); i++) {
        const [, x, y] = all[i],
          q = Math.abs(walk(i)) + wet(x, y) + middle(x, y);
        if (q < score) {
          score = q;
          best = [x, y];
        }
      }
      if (best) return best;
    }
    return null;
  }
  // Giving up is only for the endgame. In a team the others fight on, and what was theirs goes grey.
  function concede(s, pid) {
    const p = s.players[pid],
      b = s.structs.find((q) => q.k === 'base' && q.o === pid);
    if (s.over !== null || s.final === null || !p.alive || !b) return null;
    const by = s.players
      .filter((q) => q.alive && !ally(s, q.id, pid))
      .sort((a, c) => strength(s, c.id) - strength(s, a.id) || a.id - c.id)[0].id;
    p.gave = true;
    knockOut(s, pid, by, b);
    return true;
  }
  // ---- supply drops and airstrikes -----------------------------------------------
  const CRATES = ['reinforce', 'strike', 'rush', 'turncoat'];
  const strength = (s, pid) => troopCount(s, pid) + 8 * s.structs.reduce((n, b) => n + (b.o === pid), 0);
  function supply(s, dt) {
    const R = RULES.supply,
      live = s.players.filter((p) => p.alive);
    if (!R.on) return;
    if (s.t >= s.nextDrop) {
      const spot = s.drops.length < Math.max(1, Math.round(live.length / 3)) && dropSpot(s, live);
      if (spot) {
        // the four kinds come round in turn, shuffled
        if (!s.crates?.length) {
          s.crates = [...CRATES];
          if (RULES.wagon.on && s.players.length >= RULES.wagon.from && !tale(s) && !s.coach)
            s.crates.push('wagon');
          for (let i = s.crates.length - 1; i > 0; i--) {
            const j = Math.floor(rnd(s) * (i + 1));
            [s.crates[i], s.crates[j]] = [s.crates[j], s.crates[i]];
          }
        }
        const d = {
          id: s.next++,
          k: s.crates.pop(),
          x: spot[0],
          y: spot[1],
          at: s.t + R.fall,
          capBy: NOBODY,
          cap: 0,
        };
        s.drops.push(d);
        emit(s, 'drop', { x: d.x, y: d.y, kind: d.k });
        s.nextDrop = s.t + R.every * Math.max(0.6, Math.min(1.3, 4 / live.length)) * (0.8 + rnd(s) * 0.4);
      } else s.nextDrop = s.t + 2;
    }
    for (const d of s.drops) {
      if (s.t < d.at) continue;
      if (
        d.k !== 'siege' &&
        s.t > (d.left || d.at) + (d.k === 'wagon' ? RULES.wagon.life : R.life) &&
        d.capBy < 0 &&
        !(d.own >= 0)
      ) {
        d.gone = true;
        continue;
      }
      let who = NOBODY,
        mixed = false,
        still = false;
      const ring = ringOf(d),
        T = s.troops,
        dx = d.x,
        dy = d.y;
      for (let i = 0; i < T.length; i++) {
        const t = T[i],
          u = t.x - dx,
          v = t.y - dy;
        if (!(u < ring && u > -ring && hyp(u, v) < ring)) continue;
        if (who < 0) who = t.o;
        else if (!ally(s, who, t.o)) {
          mixed = true;
          break;
        }
        if (t.o === d.capBy) still = true;
      }
      d.mixed = mixed;
      if (mixed) continue; // a fight stops the clock
      if (still) who = d.capBy; // teammates share a ring: whoever began opens it, and the other carries on if they go
      if (who === d.own) who = NOBODY; // somebody's hoard: they guard it, and leave it shut
      if (d.k === 'wagon') {
        haul(s, d, who, dt);
        continue;
      }
      if (who !== d.capBy) {
        if (who < 0 || !ally(s, who, d.capBy)) d.cap = 0;
        d.capBy = who;
      }
      if (
        who >= 0 &&
        (d.cap +=
          (dt / (d.k === 'siege' ? RULES.final.open : R.open)) * (s.players[who].quick ? R.quick : 1)) >= 1
      ) {
        d.gone = true;
        openCrate(s, d, who);
      }
    }
    s.drops = s.drops.filter((d) => !d.gone);
  }
  // A wagon goes home with whoever has it to themselves, and those standing by it walk along. d.wp is its way, as a troop's.
  function haul(s, d, who, dt) {
    const W = RULES.wagon;
    d.bar = 0;
    if (who !== d.capBy) {
      if (who < 0 || !ally(s, who, d.capBy)) d.cap = 0;
      if (who < 0) d.left = s.t;
      d.capBy = who;
      d.to = null;
    }
    if (who < 0) return;
    if (d.cap < 1) {
      if ((d.cap += dt / W.hitch) < 1) return;
      d.cap = 1;
      if (s.players[who].hauls) d.v = 2;
      else if (d.v) d.v = 1;
      emit(s, 'haul', { id: d.id, x: d.x, y: d.y, o: who, was: d.had ?? NOBODY });
      d.had = who;
    }
    let b = s.structs.find((b) => b.id === d.to && b.o === who);
    if (!b) {
      let far = 1e18;
      for (const c of s.structs)
        if (c.k === 'base' && c.o === who) {
          const q = quickest(s, d.x, d.y, c.x, c.y).cost;
          if (q < far) {
            far = q;
            b = c;
          }
        }
      if (!b) return;
      d.to = b.id;
      d.wp = null;
      d.tx = b.x;
      d.ty = b.y;
      route(s, d);
    }
    const [x, y] = d.wp ? d.wp[0] : [b.x, b.y],
      l = hyp(x - d.x, y - d.y),
      m = Math.min(l, W.speed * (d.v || 1) * dt * (inWater(s, d.x, d.y) ? RULES.troop.wade * 1.5 : 1)),
      u = ((x - d.x) / (l || 1)) * m,
      v = ((y - d.y) / (l || 1)) * m;
    const gap = (w, x, y) => segDist(x, y, w.x1, w.y1, w.x2, w.y2),
      bar = wallsNear(s, d.x + u, d.y + v).find(
        (w) => !ally(s, w.o, who) && gap(w, d.x + u, d.y + v) < Math.min(14, gap(w, d.x, d.y)),
      );
    if (bar) {
      d.bar = bar.id;
      return;
    } // see `barred`
    d.x += u;
    d.y += v;
    if (d.wp && l < 6) {
      d.wp.length > 1 ? d.wp.shift() : (d.wp = null);
    }
    for (const t of s.troops)
      if (t.o === who && !t.moving && hyp(t.x - d.x, t.y - d.y) < ringOf(d)) {
        t.tx += u;
        t.ty += v;
        if (deep(s, t.tx, t.ty)) {
          t.tx = d.x;
          t.ty = d.y;
        }
      }
    if (hyp(b.x - d.x, b.y - d.y) < RULES.gate.radius) {
      d.gone = true;
      openCrate(s, d, who);
    }
  }
  // Where a wagon on its way will be in so many seconds
  function whither(d, secs) {
    if (d.k !== 'wagon' || d.capBy < 0 || !d.to || d.bar) return d;
    let x = d.x,
      y = d.y,
      left = secs * RULES.wagon.speed * (d.v || 1);
    for (const [u, v] of [...(d.wp || []), [d.tx, d.ty]]) {
      const l = hyp(u - x, v - y);
      if (l >= left) return { x: x + ((u - x) / (l || 1)) * left, y: y + ((v - y) / (l || 1)) * left };
      left -= l;
      x = u;
      y = v;
    }
    return { x, y };
  }
  // Somewhere two players can reach about equally well, leaning away from whoever is winning.
  function dropSpot(s, live) {
    const power = live.map((p) => strength(s, p.id)),
      top = live[power.indexOf(Math.max(...power))].id,
      low = live[power.indexOf(Math.min(...power))].id;
    let best = null,
      score = 1e9;
    for (let i = 0; i < 60; i++) {
      const x = 90 + rnd(s) * (s.w - 180),
        y = 90 + rnd(s) * (s.h - 180),
        luck = rnd(s) * 0.15;
      if (
        (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + 30) ||
        within(s.woods, x, y, 30) ||
        deep(s, x, y) ||
        (shores(s).length && shoreDist(s, x, y) < 70)
      )
        continue;
      if (s.structs.some((b) => hyp(b.x - x, b.y - y) < (b.k === 'base' ? RULES.gate.radius + 80 : 105)))
        continue;
      if (
        s.walls.some((w) => segDist(x, y, w.x1, w.y1, w.x2, w.y2) < 45) ||
        s.drops.some((d) => hyp(d.x - x, d.y - y) < 400)
      )
        continue;
      const near = live
        .map((p) => [
          Math.min(
            ...s.structs.filter((b) => b.o === p.id && b.k === 'base').map((b) => hyp(b.x - x, b.y - y)),
          ),
          p.id,
        ])
        .sort((a, b) => a[0] - b[0]);
      if (s.teams) {
        const i = near.findIndex((q) => !ally(s, q[1], near[0][1]));
        near[1] = near[i];
      } // the nearest two who are rivals
      const q =
        (near[1][0] - near[0][0]) / near[1][0] +
        luck +
        (near[0][1] === top ? 0.3 : 0) -
        (near[0][1] === low ? 0.25 : near[1][1] === low ? 0.1 : 0);
      if (q < score) {
        score = q;
        best = [Math.round(x), Math.round(y)];
      }
    }
    return best;
  }
  function openCrate(s, d, o) {
    const R = RULES.supply,
      p = s.players[o];
    let n = 0,
      from = NOBODY;
    p.opened = (p.opened || 0) + 1;
    if (d.k === 'reinforce')
      for (
        const most = Math.max(...s.players.map((q) => troopCount(s, q.id))),
          all = Math.max(R.reinforce[0], Math.min(R.reinforce[1], Math.round((most - troopCount(s, o)) / 3)));
        n < all;
        n++
      ) {
        // more for whoever is further behind
        const a = n * 2.39996,
          r = 12 + Math.sqrt(n) * 11;
        addTroop(s, o, d.x + cos(a) * r, d.y + sin(a) * r);
      }
    else if (d.k === 'wagon')
      for (; n < RULES.wagon.troops; n++) {
        const a = n * 2.39996,
          r = 12 + Math.sqrt(n) * 11;
        addTroop(s, o, d.x + cos(a) * r, d.y + sin(a) * r);
      }
    else if (d.k === 'siege') {
      p.siege = s.t + RULES.final.days * RULES.daySeconds;
      for (; n < RULES.final.troops; n++) {
        const a = n * 2.39996,
          r = 12 + Math.sqrt(n) * 11;
        addTroop(s, o, d.x + cos(a) * r, d.y + sin(a) * r);
      }
    } else if (d.k === 'strike') p.inv.strike = (p.inv.strike || 0) + 1;
    else if (d.k === 'rush') p.rush = s.t + R.rush;
    else {
      // a squad of the strongest rival's troops, the nearest ones, changes sides where it stands
      const foe = s.players
        .filter((q) => q.alive && !ally(s, q.id, o))
        .sort((a, b) => strength(s, b.id) - strength(s, a.id) || a.id - b.id)[0];
      const squad = s.troops
        .filter((t) => t.o === foe.id)
        .sort((a, b) => hyp(a.x - d.x, a.y - d.y) - hyp(b.x - d.x, b.y - d.y) || a.id - b.id);
      from = foe.id;
      for (const t of squad.slice(0, Math.min(R.turncoat, Math.ceil(squad.length / 2)))) {
        n++;
        t.o = o;
        t.moving = false;
        t.wp = null;
        t.tx = t.x;
        t.ty = t.y;
        t.run = 0;
        emit(s, 'turn', { x: t.x, y: t.y, o });
      }
    }
    emit(s, 'open', { x: d.x, y: d.y, o, kind: d.k, n, from });
  }
  function bombs(s) {
    const R = RULES.strike;
    let hit = false;
    for (const m of s.bombs)
      if (s.t >= m.at) {
        m.gone = hit = true;
        emit(s, 'boom', { x: m.x, y: m.y, o: m.o });
        for (const t of s.troops)
          if (hyp(t.x - m.x, t.y - m.y) < R.r && d6(s) <= R.dies) {
            t.dead = true;
            s.players[t.o].lost++;
            if (!ally(s, t.o, m.o)) s.players[m.o].kills++;
            emit(s, 'die', { x: t.x, y: t.y, o: t.o });
          }
        for (const w of s.walls)
          if (segDist(m.x, m.y, w.x1, w.y1, w.x2, w.y2) < R.r) {
            const up = w.hp > 0;
            w.hp -= R.wall;
            if (up && w.hp <= 0) {
              fell(s, w);
              emit(s, 'break', { x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: w.o });
            }
          }
      }
    if (hit) {
      s.bombs = s.bombs.filter((m) => !m.gone);
      s.troops = s.troops.filter((t) => !t.dead);
      s.walls = s.walls.filter((w) => w.hp > 0);
      cache(s).walls = null;
    }
  }
  // Losing your last base ends you: outposts go grey for anyone to take, walls fall, troops scatter.
  function knockOut(s, who, by, at) {
    const p = s.players[who];
    p.alive = p.stand = false;
    p.place = 1 + s.players.filter((q) => q.alive).length;
    p.siege = 0;
    p.by = p.gave ? NOBODY : by;
    if (s.crown === who) s.crown = NOBODY;
    p.offer = null;
    p.rubble = [];
    p.inv = { barracks: 0, castle: 0, wall: 0, strike: 0 };
    for (const b of s.structs) {
      if (b.o === who) {
        b.o = NOBODY;
        b.spawn = 0;
      }
      if (b.capBy === who) {
        b.capBy = NOBODY;
        b.cap = 0;
      }
      if (b.capBy === b.o) {
        b.capBy = NOBODY;
        b.cap = 0;
      }
    }
    for (const t of s.troops) if (t.o === who) emit(s, 'die', { x: t.x, y: t.y, o: who });
    s.troops = s.troops.filter((t) => t.o !== who);
    s.walls = s.walls.filter((w) => w.o !== who);
    cache(s).walls = null;
    emit(s, 'out', { who, by, x: at.x, y: at.y, gave: !!p.gave });
    // One player, or one team, is left. s.over names one of the winners: ask ally() who else won.
    const left = s.players.filter((q) => q.alive);
    if (left.every((q) => ally(s, q.id, left[0].id))) {
      s.over = left[0].id;
      emit(s, 'over', { who: s.over });
    }
  }

  // Wars saved before drops, forests and hills, or lakes and coasts, existed, or while there were still boats
  function fit(s) {
    s.coast ||= [];
    s.lakes ||= [];
    s.woods ||= [];
    s.hills ||= [];
    s.bridges ||= [];
    s.drops ||= [];
    s.bombs ||= [];
    s.nextDrop ??= s.t + RULES.supply.first;
    s.crown ??= NOBODY;
    s.morrow ??= null;
    s.final ??= null;
    s.siegeAt ??= 0;
    for (const p of s.players) {
      p.team ??= p.id;
      p.inv.strike ||= 0;
      p.rubble ||= [];
      p.spur ??= 1;
      p.by ??= NOBODY;
    }
    return disembark(s);
  }

  function disembark(s) {
    s.structs = s.structs.filter((b) => RULES[b.k]);
    if (s.place && !SHAPES[s.place[0]]) s.place[0] = 'mere';
    for (const t of s.troops)
      if (t.sail !== undefined) {
        if (t.sail || t.wp?.some((w) => w[3])) {
          [t.x, t.y] = ashore(s, t.x, t.y);
          t.px = t.x;
          t.py = t.y;
          t.wp = null;
        }
        delete t.sail;
      }
    return s;
  }

  const Sim = {
    tale,
    inside,
    whither,
    ally,
    deep,
    ashore,
    dryWay,
    shoreDist,
    quickest,
    country,
    SHAPES,
    CLIMATES,
    fit,
    WOOD,
    height,
    onBridge,
    inWater,
    hidden,
    charging,
    mendGate,
    sieging,
    ringOf,
    rings,
    RULES,
    HOUR,
    DAYS,
    NOBODY,
    blank,
    addStruct,
    addWall,
    addTroop,
    create,
    step,
    order,
    place,
    placeWall,
    choose,
    apply,
    pack,
    unpack,
    mark,
    sin,
    cos,
    atan2,
    blockedAt,
    wallBlockedAt,
    offMap,
    structAt,
    housing,
    troopCount,
    strength,
    riverDist,
    segDist,
    cross,
    rnd,
  };
  if (typeof module !== 'undefined') module.exports = Sim;
  else root.Sim = Sim;
})(typeof self !== 'undefined' ? self : globalThis);
