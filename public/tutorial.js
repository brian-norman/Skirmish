'use strict';
// A small practice map and twenty-five things to do on it, in two parts: the basics, then tactics. Each step finishes when you have done it.
(root => {
const ME = 0, RED = 1, { RULES } = Sim, hyp = Math.hypot;
let P; // where things are on this map
function lay(portrait) { // also needed on its own, to come back to a saved lesson
  P = portrait ? { w: 800, h: 1240, me: [400, 940], post: [400, 600], foe: [400, 250], spot: [165, 760], line: [[320, 1105], [480, 1105]], storm: [400, 1215], face: [400, 765], past: [610, 570],
                   keep: [575, 765], camp: [150, 590], crate: [665, 610], gate: [400, 382], river: [[-40, 452], [400, 452], [1400, 452]],
                   wood: [655, 905], bait: [735, 700], lure: [735, 1100], hill: [130, 965], climb: [130, 1115], bridge: [655, 452, 0, 1], over: [655, 345], lake: [690, 205, 68], shore: [690, 75] }
               : { w: 1320, h: 820, me: [270, 420], post: [645, 420], foe: [1040, 420], spot: [380, 180], line: [[190, 610], [350, 610]], storm: [270, 785], face: [500, 420], past: [720, 555],
                   keep: [560, 580], camp: [640, 165], crate: [700, 645], gate: [908, 420], river: [[832, -40], [832, 410], [832, 1500]],
                   wood: [470, 715], bait: [690, 765], lure: [250, 765], hill: [150, 145], climb: [150, 16], bridge: [832, 640, 1, 0], over: [945, 640], lake: [1090, 700, 72], shore: [1235, 700] };
}
function build(portrait, colors) {
  const s = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: 7, colors })));
  lay(portrait);
  s.w = P.w; s.h = P.h; s.river = P.river; s.bridges = [P.bridge]; s.coast = []; // ground is one forest, one hill, one bridge and one lake
  s.lakes = [Array.from({ length: 18 }, (_, i) => { const a = i * Math.PI / 9, r = P.lake[2] * (1 + 0.06 * Math.cos(3 * a)); return [Math.round(P.lake[0] + Math.cos(a) * r), Math.round(P.lake[1] + Math.sin(a) * r)]; })];
  s.woods = [[0, -8, 50], [42, 14, 34], [-42, 14, 34]].map(([x, y, r]) => [P.wood[0] + x, P.wood[1] + y, r]); s.hills = [[...P.hill, 78]];
  s.nextDrop = 1e9; s.scripted = true; // the only crate is the one in the lesson
  s.players[RED].ai = false;
  for (const o of [ME, RED]) {
    const b = s.structs.find(b => b.k === 'base' && b.o === o), [x, y] = o === ME ? P.me : P.foe, dx = x - b.x, dy = y - b.y;
    b.x = x; b.y = y;
    for (const w of s.walls) if (w.o === o) { w.x1 += dx; w.x2 += dx; w.y1 += dy; w.y2 += dy; }
    for (const t of s.troops) if (t.o === o) { t.x += dx; t.y += dy; t.px = t.tx = t.x; t.py = t.ty = t.y; }
    if (o === RED) b.spawn = -1e6; // Red sits still and trains nobody
  }
  const post = s.structs.find(b => b.k === 'barracks'); [post.x, post.y] = P.post;
  s.structs = s.structs.filter(b => b.k === 'base' || b === post);
  let keep = 4; s.troops = s.troops.filter(t => t.o === ME || keep-- > 0);
  return s;
}
const post = s => s.structs.find(b => b.x === P.post[0] && b.y === P.post[1]);
const camp = s => s.structs.find(b => b.x === P.camp[0] && b.y === P.camp[1] - 34);
const red = s => s.structs.find(b => b.x === P.foe[0] && b.y === P.foe[1]);
const near = ([x, y], r) => [[x - r, y - r], [x + r, y + r]];
const heading = (s, [x, y], r) => s.troops.some(t => t.o === ME && hyp(t.tx - x, t.ty - y) < r);
const marching = (s, [x, y], r) => s.troops.some(t => t.o === ME && t.moving && hyp(t.tx - x, t.ty - y) < r); // and not there yet
// Put troops on the map: a rival squad, or enough of our own that nobody gets stuck.
function squad(s, o, n, [x, y], face) {
  const proto = s.troops.find(t => t.o === ME), out = [];
  for (let i = 0; i < n; i++) { const X = x + Math.cos(i * 2.4) * Math.sqrt(i * 58), Y = y + Math.sin(i * 2.4) * Math.sqrt(i * 58);
    const t = { ...proto, id: s.next++, o, x: X, y: Y, px: X, py: Y, tx: X, ty: Y, a: face ?? proto.a, moving: false, wp: null, wall: 0, wait: 0, run: 0 }; s.troops.push(t); out.push(t.id); }
  return out;
}
const muster = (s, n, at = P.post) => { const have = s.troops.filter(t => t.o === ME && hyp(t.x - at[0], t.y - at[1]) < 240).length; if (have < n) squad(s, ME, n - have, [at[0], at[1] + 45]); };
const mine = (s, [x, y], r) => s.troops.filter(t => t.o === ME && hyp(t.x - x, t.y - y) < r).length;
const crate = s => { const d = { id: s.next++, k: 'strike', x: P.crate[0], y: P.crate[1], at: s.t + RULES.supply.fall, capBy: -1, cap: 0 }; s.drops = [d]; s.ev.push({ k: 'drop', x: d.x, y: d.y, kind: d.k }); };
const bring = s => { s.drops = [{ id: s.next++, k: 'siege', x: P.over[0], y: P.over[1], at: s.t + RULES.supply.fall, capBy: -1, cap: 0 }]; s.ev.push({ k: 'drop', x: P.over[0], y: P.over[1], kind: 'siege' }); };
const besiege = s => { s.players[ME].siege = s.t + RULES.final.days * RULES.daySeconds; };
const pick = 'Select all your troops, then tap';
const strays = s => s.troops.filter(t => t.o === RED && hyp(t.tx - P.foe[0], t.ty - P.foe[1]) > 150);
const reds = s => strays(s).length;
const clear = s => { const gone = new Set(strays(s)); s.troops = s.troops.filter(t => !gone.has(t)); };

// Two troops walk up to each other on the map and roll, slowly and by themselves: a learner who had to tap here would think every battle needs it.
// Nothing here touches the war: render.js draws s.duel, and `t` is the seconds into this round. Rounds are fixed, [our dice, their dice], so that each
// shows what it is meant to. On a hill, `up` says who stands at the top in each round.
const MEET = 1.4, WAIT = 4.2, ROLL = 0.9, SHOW = 5.5; // they have met, they roll, how long that takes, and time to read what came of it
const face = (s, at, rounds, up) => { s.duel = { x: at[0], y: at[1], rounds, up, n: 0, t: 0, last: 0, over: false }; };
const fight = (s, e) => { const d = s.duel, was = d.t; if (d.last && !e.paused) d.t += Math.min(0.1, e.now - d.last); d.last = e.now;
  if (d.t > WAIT + ROLL + SHOW) { if (d.n + 1 < d.rounds.length) { d.n++; d.t = 0; } else d.over = true; } return was < WAIT && d.t >= WAIT ? 'roll' : false; };
const atop = s => { const up = s.troops.filter(t => t.o === ME && hyp(t.tx - P.hill[0], t.ty - P.hill[1]) < 78), n = up.filter(t => !t.moving && t.high).length; return n >= 12 || n >= 5 && up.every(t => !t.moving); }; // settled on the hill, however many were sent
const phase = e => e.s.duel.t < WAIT + ROLL ? 'wait' : 'shown';
const raze = s => { s.walls = s.walls.filter(w => !s.breach?.includes(w.id)); }; // what is left of the practice ring
const rivalWall = s => s.walls.filter(w => s.breach?.includes(w.id));

// What everything is, before anything is asked of anyone: one thing at a time, named on the map, tapped to go on.
const TOUR = [
  { at: 'me', r: 40, wide: 150, tag: () => 'Your base', say: e => `Welcome! You are ${e.me}. The big star is your base: your home, where new troops are trained. Tap it.` },
  { at: 'me', r: 84, wide: 150, tag: () => 'Your troops', say: () => 'The small dots around it are your troops. They walk, fight and capture things for you. Tap them.' },
  { at: 'post', r: 44, wide: 120, tag: () => 'Barracks', say: () => 'A hall like this is a barracks. It trains more troops for whoever owns it. Grey means nobody does yet. Tap it.' },
  { at: 'foe', r: 56, wide: 150, tag: e => `${e.foe}'s base`, say: e => `This is ${e.foe}, your rival. Capture every rival base to win. Lose your last one and you are out. Tap it.` },
];

// e: {s, sel, busy, looked, touch, me, foe, wait, now, paused}. enter(s) sets the scene, tick(s, e) keeps it going (true: frame the view again, 'roll': dice are thrown),
// tap(s, x, y, now) takes over taps on the map, pace slows the war down, and
// skip(s) leaves the map as if the step had been done, so that any step can be passed over.
const STEPS = [
  { id: 'tour', say: e => TOUR[e.s.stage || 0].say(e), view: s => { const q = TOUR[Math.min(s.stage, TOUR.length - 1)]; return near(P[q.at], q.wide); }, mark: e => { const q = TOUR[e.s.stage || 0]; return [{ at: P[q.at], r: q.r, tag: q.tag(e) }]; }, done: e => e.s.stage >= TOUR.length,
    tap: (s, x, y) => { const q = TOUR[s.stage], at = P[q.at]; if (hyp(x - at[0], y - at[1]) > q.r + 40) return false; s.stage++; s.pan = s.stage < TOUR.length; return q.at === 'me' ? 'hop' : true; }, tick: s => { const p = s.pan; s.pan = false; return p; } },
  { id: 'gather', say: e => (e.touch ? 'Now pick up your troops. Hold a finger down beside your base until the circle covers them, then let go.' : 'Now pick up your troops. Hold the mouse button down beside your base until the circle covers them, then let go.') + (e.wait > 12 ? ' Or press Select all.' : ''),
    view: () => near(P.me, 150), mark: () => [{ at: P.me, r: 92 }], done: e => e.sel > 0 && !e.busy },
  { id: 'send', say: e => e.sel ? `Got them! Now ${e.touch ? 'tap' : 'click'} the grey barracks to send them there and capture it.` : 'Pick up your troops again, or press Select all. Then tap the grey barracks.',
    view: () => [...near(P.me, 120), ...near(P.post, 60)], mark: () => [{ at: P.post, r: 44, tag: 'Barracks' }], done: e => post(e.s).o === ME || heading(e.s, P.post, RULES.barracks.attackRadius + 20) },
  { id: 'hold', say: e => post(e.s).capBy === ME ? 'You are capturing it. Stay close until the dial is full.' : heading(e.s, P.post, 95) ? 'On their way. Your own troops walk straight through your walls.' : 'Send your troops back to the grey barracks.',
    mark: e => post(e.s).capBy === ME ? [] : [{ at: P.post, r: 44 }], done: e => post(e.s).o === ME, skip: s => { const b = post(s); b.o = ME; b.capBy = -1; b.cap = 0; } },
  { id: 'build', say: () => `It is yours! It trains troops and makes room for ${RULES.barracks.houses} more. Drag another from below into the dotted ring.`, tray: 'barracks',
    view: () => [...near(P.me, 130), ...near(P.spot, 50)], mark: () => [{ at: P.spot, r: 34, tag: 'Barracks here' }], done: e => e.s.players[ME].inv.barracks < 1, skip: s => { Sim.place(s, ME, 'barracks', ...P.spot); s.players[ME].inv.barracks = 0; } },
  { id: 'look', say: e => `Now look around. Drag the map to move, and ${e.touch ? 'pinch' : 'scroll'} to zoom.`, done: e => e.looked },
  { id: 'dice', note: 'dice', say: e => ({ wait: e.s.duel.n ? 'Here come two more. You never roll yourself, it just happens.' : 'When two troops meet, they fight by themselves. Each rolls a die. Just watch.', shown: e.s.duel.n ? '2 against 6. This time yours is gone. Luck turns, so bring more troops than they have.' : '5 beats 3. The higher number lives, the lower one is gone.' })[phase(e)],
    enter: s => face(s, P.face, [[[5], [3]], [[2], [6]]]), view: () => near(P.face, 90), tap: () => false, tick: fight, done: e => e.s.duel.over },
  { id: 'wall', say: e => `${e.foe} is coming from below! ${e.touch ? 'Tap' : 'Click'} the wall button, then draw a wall along the dotted line.`, tray: 'wall',
    view: () => [...near(P.me, 130), ...near(P.line[0], 25), ...near(P.line[1], 25)], mark: () => [{ line: P.line }], done: e => e.s.players[ME].inv.wall <= 4 && !e.busy,
    skip: s => { const [[x, y], [z]] = P.line; for (let i = x; i < z; i += RULES.wall.length) Sim.placeWall(s, ME, { x1: i, y1: y, x2: i + RULES.wall.length, y2: y }); } },
  { id: 'raid', pace: 0.45, say: e => strays(e.s).some(t => t.wall) ? 'Stuck! Rivals must break a wall or find a way round it. Your own troops walk straight through.' : e.s.troops.some(t => t.o === ME && t.aid) ? 'Your troops run to help by themselves. Watch the dice over each fight.' : 'Here they come. Watch what your wall does.',
    enter: s => { const have = mine(s, P.me, 130); if (have < 8) squad(s, ME, 8 - have, [P.me[0], P.me[1] - 60]); Sim.order(s, RED, squad(s, RED, 4, P.storm, -Math.PI / 2), ...P.me); }, view: () => [...near(P.me, 110), ...near(P.storm, 20)], done: e => !reds(e.s), skip: clear },
  { id: 'break', note: 'walls', pace: 0.75, all: true, say: e => e.s.troops.some(t => t.o === ME && t.wall) ? 'They are breaking it. The more troops you send, the faster it falls.' : marching(e.s, P.past, 50) ? 'On their way. They will have to break through.' : `This ring is ${e.foe}'s wall, so it stops you. ${e.sel ? 'Tap' : pick} inside it to break in.`,
    enter: s => { muster(s, 10); s.breach = Array.from({ length: 8 }, (_, i) => { const c = k => [P.past[0] + Math.cos((k + 0.5) * Math.PI / 4) * 52, P.past[1] + Math.sin((k + 0.5) * Math.PI / 4) * 52], w = Sim.addWall(s, RED, ...c(i), ...c(i + 1)); w.hp = 60; return w.id; }); }, // a closed ring, because troops go round a wall when they can
    view: () => [...near(P.post, 70), ...near(P.past, 75)], mark: e => e.s.troops.some(t => t.o === ME && t.wall) ? [] : [{ at: P.past, r: 26 }], done: e => rivalWall(e.s).length < 8, skip: s => raze(s) },
  { id: 'day', enter: s => raze(s), say: () => 'Watch the clock: one lap is a day. Each morning everyone gets walls and picks one more thing to build.', clock: true, done: e => e.s.day > 0 && !e.s.players[ME].offer,
    skip: s => { if (s.day < 1) { s.day = 1; s.t = RULES.daySeconds + 0.01; s.players[ME].inv.wall += RULES.dailyWalls; } s.players[ME].offer = null; } },
  { id: 'castle', say: () => 'A castle helps the troops inside its circle win. Drag it into the dotted ring.', tray: 'castle',
    enter: s => { s.players[ME].inv.castle = Math.max(1, s.players[ME].inv.castle); }, view: () => [...near(P.post, 90), ...near(P.keep, 90)], mark: () => [{ at: P.keep, r: 34, tag: 'Castle here' }], done: e => e.s.structs.some(b => b.k === 'castle' && b.o === ME),
    skip: s => { s.players[ME].inv.castle = 1; Sim.place(s, ME, 'castle', ...P.keep); s.players[ME].inv.castle = 0; } },
  { id: 'extra', say: e => ({ wait: 'Inside the circle you roll two dice, and only the best one counts. Watch.', shown: 'Your 6 counts, so you win. Hills, long run-ups and attacks from behind earn extra dice too.' })[phase(e)],
    enter: s => { const b = s.structs.find(b => b.k === 'castle' && b.o === ME); face(s, b ? [b.x, b.y - 66] : P.keep, [[[2, 6], [4]]]); }, view: s => near([s.duel.x, s.duel.y + 30], 100), tap: () => false, tick: fight, done: e => e.s.duel.over },
  // ---- the basics end here ----
  { id: 'charge', part: 1, say: e => reds(e.s) && e.s.troops.some(t => t.o === ME && t.moving) ? 'See the tails? That is a charge. Hitting someone from behind earns an extra die too.' : `Troops that run a good way before they hit roll an extra die. ${e.sel ? 'Tap' : pick} this camp to charge it.`,
    all: true, enter: s => { muster(s, 12); squad(s, RED, 6, P.camp, -Math.PI / 2); s.structs.push({ id: s.next++, k: 'barracks', o: RED, x: P.camp[0], y: P.camp[1] - 34, spawn: -1e6, capBy: -1, cap: 0 }); s.crown = RED; }, view: () => [...near(P.post, 90), ...near(P.camp, 70)], mark: e => e.s.troops.some(t => t.o === ME && t.moving) ? [] : [{ at: P.camp, r: 40 }], done: e => !reds(e.s), skip: clear },
  { id: 'crown', note: 'crown', say: e => camp(e.s).capBy === ME ? 'Stay close until the dial is full. Fresh troops will join you on the spot.' : marching(e.s, [camp(e.s).x, camp(e.s).y], 95) ? 'On their way. Robbing the strongest player pays.' : `The crown marks the strongest player, and robbing them pays. ${e.sel ? 'Tap' : pick} this barracks to take it.`,
    all: true, view: () => [...near(P.post, 80), ...near(P.camp, 100)], mark: e => camp(e.s).capBy === ME ? [] : [{ at: [camp(e.s).x, camp(e.s).y], r: 44 }], done: e => camp(e.s).o === ME, skip: s => { const b = camp(s); b.o = ME; b.capBy = -1; b.cap = 0; } },
  { id: 'crate', note: 'crate', say: e => e.s.drops[0]?.capBy === ME ? 'Opening. Crates bring troops, an airstrike, a burst of speed, or rivals who switch sides.' : heading(e.s, P.crate, 60) ? 'Stay in the ring when it lands. In a real war, rivals will want it too.' : `A supply crate is falling! ${e.sel ? 'Tap' : pick} the ring.`,
    all: true, enter: s => { s.crown = -1; muster(s, 10); s.players[ME].inv.strike = 0; crate(s); }, tick: s => { if (!s.drops.length && !s.players[ME].inv.strike) crate(s); },
    view: () => [...near(P.post, 80), ...near(P.crate, 80)], mark: e => e.s.drops[0]?.capBy === ME || heading(e.s, P.crate, 60) ? [] : [{ at: P.crate, r: 66 }], done: e => e.s.players[ME].inv.strike > 0, skip: s => { s.drops = []; s.players[ME].inv.strike = 1; } },
  { id: 'strike', say: e => e.s.bombs.length ? 'Incoming! Everyone sees where it will land, and has a moment to run.' : `You got an airstrike! Drag it onto ${e.foe}'s wall. It breaks walls and hits half of the troops there, even yours.`, tray: 'strike',
    view: () => [...near(P.gate, 100), ...near(P.foe, 140)], mark: e => e.s.bombs.length ? [] : [{ at: P.gate, r: RULES.strike.r }], done: e => e.s.players[ME].inv.strike < 1 && !e.s.bombs.length, skip: s => { s.players[ME].inv.strike = 0; s.bombs = []; } },
  { id: 'wood', note: 'wood', say: e => e.s.lured ? 'Here they come, and they cannot see you! The first blow from the trees rolls an extra die.' : heading(e.s, P.wood, 90) ? 'Forests hide troops until a rival is close. Nobody can charge in there.' : `Set an ambush. ${e.sel ? 'Tap' : pick} the forest.`,
    all: true, enter: s => { muster(s, 12); s.lured = false; }, tick: s => { if (!s.lured && mine(s, P.wood, 80) >= 8) { s.lured = true; Sim.order(s, RED, squad(s, RED, 5, P.bait), ...P.lure); } },
    view: () => [...near(P.wood, 110), P.bait, P.post], mark: e => heading(e.s, P.wood, 90) ? [] : [{ at: P.wood, r: 60 }], done: e => e.s.lured && !reds(e.s), skip: clear },
  { id: 'slope', note: 'hill', say: e => ({ wait: e.s.duel.n ? `Now the other way round: ${e.foe} holds the top and you attack uphill.` : 'This is a hill, and each ring is a step up. You stand higher here, so you roll two dice.',
      shown: e.s.duel.n ? 'Their best die counts now. Avoid attacking uphill: go round, or wait for them to come down.' : 'Your best die counts. From higher ground you win more than twice as often as they do.' })[phase(e)],
    enter: s => face(s, P.hill, [[[2, 5], [4]], [[4], [1, 6]]], [0, 1]), view: () => near(P.hill, 110), tap: () => false, tick: fight, done: e => e.s.duel.over },
  { id: 'hill', say: e => heading(e.s, P.hill, 80) ? 'Climbing is slow, so be there before your rival. Wait for them to come.' : `So take the high ground first. ${e.sel ? 'Tap' : pick} the top of the hill.`,
    all: true, enter: s => muster(s, 12), view: () => [...near(P.hill, 110), ...near(P.me, 100)], mark: e => heading(e.s, P.hill, 80) ? [] : [{ at: P.hill, r: 31, tag: 'The top' }], done: e => atop(e.s), skip: s => { muster(s, 12); squad(s, ME, 8, P.hill); } },
  { id: 'uphill', pace: 0.45, say: e => e.s.troops.some(t => t.o === RED && t.high) ? `${e.foe} is fighting uphill: one die against your two. Watch who falls.` : `Here comes ${e.foe}! Climbing slows them down. Stay on top, or charge down: a short run is enough.`,
    enter: s => Sim.order(s, RED, squad(s, RED, 12, P.climb), ...P.hill), view: () => [...near(P.hill, 100), ...near(P.climb, 20)], done: e => !reds(e.s), skip: clear },
  { id: 'bridge', note: 'river', say: e => heading(e.s, P.over, 70) ? 'They find the bridge by themselves when it is quicker.' : `Rivers make troops slow and stop a charge. Bridges do not. ${e.sel ? 'Tap' : pick} across the river.`,
    all: true, enter: s => muster(s, 16), view: () => [...near(P.post, 80), ...near(P.over, 70)], mark: e => heading(e.s, P.over, 70) ? [] : [{ at: P.over, r: 50 }], done: e => mine(e.s, P.over, 90) >= 5 },
  { id: 'lake', note: 'lake', say: e => heading(e.s, P.shore, 70) ? 'See them walk round? The ground between two shores is a good place to hold.' : `Lakes and the sea are too deep to cross. ${e.sel ? 'Tap' : pick} the far side of the lake.`,
    all: true, enter: s => muster(s, 12, P.over), view: () => [...near(P.over, 70), ...near(P.shore, 60)], mark: e => heading(e.s, P.shore, 70) ? [] : [{ at: P.shore, r: 44 }], done: e => mine(e.s, P.shore, 80) >= 5, skip: s => { squad(s, ME, 8, P.shore); } },
  { id: 'siege', note: ['final', 'siege'], say: e => e.s.drops[0]?.capBy === ME ? 'Hold on! It brings troops and siege power: for a day, walls and buildings fall much faster.' : heading(e.s, P.over, 80) ? 'In the endgame, takeovers are twice as fast, there are no new barracks, and even walls round a base crumble.' : `Two sides left: the endgame! A siege crate lands between you. ${e.sel ? 'Tap' : pick} the ring.`,
    all: true, enter: s => { s.final = s.t; muster(s, 12, P.shore); bring(s); }, tick: s => { if (!s.drops.length && !s.players[ME].siege) bring(s); },
    view: () => [...near(P.shore, 60), ...near(P.over, 110)], mark: e => e.s.drops[0]?.capBy === ME || heading(e.s, P.over, 80) ? [] : [{ at: P.over, r: RULES.final.r }], done: e => e.s.players[ME].siege > 0, skip: s => { s.drops = []; besiege(s); } },
  { id: 'take', say: e => red(e.s).capBy === ME ? 'Stay until the dial is full. Whoever loses their last base is out.' : heading(e.s, P.foe, 150) ? `${e.foe} makes a last stand: cornered at their last base, their troops roll an extra die.` : `Now win the war! ${e.sel ? 'Tap' : pick} ${e.foe}'s base.`,
    all: true, enter: s => { s.players[RED].stand = true; besiege(s); }, view: () => [...near(P.post, 60), ...near(P.foe, 150)], mark: e => red(e.s).capBy === ME ? [] : [{ at: P.foe, r: 56 }], done: () => false }, // ends when the base falls
];
const BASICS = STEPS.findIndex(q => q.part);

// Keeps the lesson from coming to a dead end, whatever the learner does.
function care(s, i) {
  if (STEPS[i].id !== 'take') { const b = red(s); b.capBy = -1; b.cap = 0; } // taking the base would end the lesson early
  for (const b of s.structs) if (b.o === ME && b.capBy === RED) { b.capBy = -1; b.cap = 0; }
  if (i > 3 && s.troops.filter(t => t.o === ME).length < 6) muster(s, 10);
  if (STEPS[i].id === 'charge') return; // that camp is meant to sit still
  if (s.at !== i) { s.at = i; s.from = s.t; }
  const out = strays(s); if (out.length && out.length < 4 && s.t - s.from > 30) { Sim.order(s, RED, out.map(t => t.id), ...P.foe); return; } // the last of a raid that drags on go home
  const idle = out.filter(t => !t.moving && hyp(t.x - t.tx, t.y - t.ty) < 30);
  if (idle.length && !(s.t < s.hunt)) { // a raider with nothing to do comes looking for you
    s.hunt = s.t + 4; const r = idle[0]; let n = null, d = 1e9; for (const t of s.troops) if (t.o === ME && hyp(t.x - r.x, t.y - r.y) < d) { d = hyp(t.x - r.x, t.y - r.y); n = t; }
    if (n) Sim.order(s, RED, idle.map(t => t.id), n.x, n.y);
  }
}
// What to say when something else happened than the learner meant. Nothing means carry on as before.
function slip(k, e, st, why) {
  if (k === 'spot') return `${why}. ${st.tray === 'barracks' || st.tray === 'castle' ? 'Try the dotted ring.' : 'Try another place.'}`;
  if (k === 'off') return 'That is off the map. Tap somewhere on it.';
  if (e.sel || !(st.all || st.id === 'gather' || st.id === 'send')) return '';
  if (k === 'free') return 'A right-click lets your troops go. Pick them up again, then left-click where they should go.';
  if (k === 'tap') return `Nearly! ${e.touch ? 'Keep your finger down' : 'Keep the button down'} beside your troops. A circle grows and picks up everyone inside it.`;
  if (k === 'drag' && st.id === 'gather') return 'Dragging moves the map. To pick up troops, hold still beside them until the circle covers them.';
  return '';
}
root.Lesson = { build, lay, STEPS, MEET, WAIT, ROLL, BASICS, care, slip };
})(self);
globalThis.build?.('13077c5d'); // written by test/stamp.js
