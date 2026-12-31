// A new war: chooses a country, seats the players round it and fills it in, all by chance.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin, TAU } from '../exact-math.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { quickest } from '../ground/ways.ts';
import { blockedAt } from '../placement.ts';
import { teamOf } from '../players.ts';
import { NOBODY, RULES } from '../rules.ts';
import { addStruct, addTroop, addWall } from '../things.ts';
import type { Circle, ClimateName, CreateOptions, Land, Point, State } from '../types.ts';
import { blank } from './blank.ts';
import { CLIMATES, SHAPES } from './countries.ts';
import { pointTowards } from './fields.ts';
import { hillGrowth, lakeGrowth, placeForm, pondGrowth, woodGrowth } from './forms.ts';
import { growForEveryone, growInRegion } from './growth.ts';
import { LANDS } from './lands.ts';
import { mould } from './mould.ts';
import { lakeOutline, makeCoast } from './shores.ts';
import { makeBridges, makeMoat, makeRiver } from './waterways.ts';

/** Draws a shape or a climate: one of the names in a table, each as often as its `odds` say, 1 if they are missing. */
function drawByOdds<K extends string>(s: State, table: Record<K, { odds?: number }>): K {
  const ks = Object.keys(table) as K[]; // the tables have no other keys
  let q = rnd(s) * ks.reduce((n, k) => n + (table[k].odds || 1), 0);
  for (const k of ks) if ((q -= table[k].odds || 1) < 0) return k;
  return ks[0];
}

/** Puts up a grey building as near to (x, y) as it can stand, within `reach`, and well apart from the others. None if there is no room. */
function addNeutralNear(s: State, k: 'barracks' | 'castle', x: number, y: number, reach: number) {
  for (let i = 0; i < 90; i++) {
    const a = rnd(s) * TAU;
    const r = (reach * i) / 90;
    const px = x + cos(a) * r;
    const py = y + sin(a) * r;
    if (
      !blockedAt(s, NOBODY, k, px, py) &&
      (!shoresOf(s).length || shoreDist(s, px, py) > 62) &&
      s.structs.every((b) => lengthOf(b.x - px, b.y - py) > 165)
    ) {
      return addStruct(s, k, NOBODY, px, py);
    }
  }
}

/** Makes a new war. teams: a number for each player, or null for everyone against everyone. Teammates get bases next to each other. */
export function create({
  players = 4,
  seed = 1,
  colors = null,
  human = true,
  shape = null,
  climate = null,
  teams = null,
}: CreateOptions = {}): State {
  const n = players;
  const s = blank({ players, w: 0, h: 0, seed, colors, human });
  const G = RULES.gate;
  if (teams) {
    s.teams = true;
    for (const p of s.players) p.team = teams[p.id];
  }
  const seat = s.players
    .map((p) => p.id)
    .sort((a, b) => teamOf(s, a) - teamOf(s, b) || a - b)
    .reduce<number[]>((at, id, i) => {
      at[id] = i;
      return at;
    }, []); // where on the ring each player sits
  let form = drawByOdds(s, SHAPES);
  let air: ClimateName | 'mixed' = drawByOdds(s, CLIMATES);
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
  ) {
    form = 'plains';
  }
  const F = SHAPES[form];
  const ratio = F.ratio || 0.74;
  const wide = (1250 + n * 160) * (F.size || 1) * Math.sqrt(0.74 / ratio);
  const w = (s.w = Math.round(wide));
  const h = (s.h = Math.round(wide * ratio));
  const cx = w / 2;
  const cy = h / 2;
  // Turn the ring of bases so that nobody is hemmed in more than anyone else. The best of a few is even enough, and still varied.
  const home = (a0: number, i: number): Point => [
    cx + cos(a0 + (i * TAU) / n) * (w / 2 - 205),
    cy + sin(a0 + (i * TAU) / n) * (h / 2 - 205),
  ];
  let a0 = 0;
  let even = -1;
  for (let k = 0; k < 6; k++) {
    const a = rnd(s) * TAU;
    const at = Array.from({ length: n }, (_, i) => home(a, i));
    const apart = (p: Point, q: Point) => lengthOf(p[0] - q[0], p[1] - q[1]);
    const press = at.map((p) => at.reduce((t, q) => (p === q ? t : t + 1 / (apart(p, q) * apart(p, q))), 0));
    const e = n < 3 ? apart(...(at as [Point, Point])) / w : Math.min(...press) / Math.max(...press); // how much rivals bear down on each seat
    if (e > even) {
      even = e;
      a0 = a;
    }
  }
  for (let i = 0; i < n; i++) addStruct(s, 'base', i, ...home(a0, seat[i]));
  const parts: Partial<Land> = F.land ? LANDS[F.land](s, a0) : {};
  const group = parts.group || ((i: number) => i);
  if (F.land) mould(s, parts.field!);
  else if (F.coast) makeCoast(s, a0, F);
  if (F.mere) {
    const k = 0.8 + rnd(s) * 0.25;
    s.lakes.push(lakeOutline(s, cx, cy, Math.min(w * 0.17, h * 0.24) * k, 0.05));
  }
  for (const b of [...s.structs]) {
    const { x, y, o: i } = b;
    for (let k = 0; k < G.segments; k++) {
      const p = (k * TAU) / G.segments;
      const q = ((k + 1) * TAU) / G.segments;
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
  const A = CLIMATES[mixed ? 'meadow' : (air as ClimateName)]; // `mixed` is set whenever `air` is that
  if (F.heart === 'moat') makeMoat(s);
  else if (RULES.river.on && rnd(s) < A.river && !F.land && !F.dry) makeRiver(s, a0);
  if (RULES.neutrals) {
    if (F.mere) {
      for (const i of [0, Math.floor(n / 2)]) {
        // one on either shore, each halfway between two bases, or the only one would be somebody's gift
        const a = a0 + ((i + 0.5) * TAU) / n;
        let r = 0;
        while (
          r < 0.4 &&
          (deep(s, cx + cos(a) * w * r, cy + sin(a) * h * r) ||
            shoreDist(s, cx + cos(a) * w * r, cy + sin(a) * h * r) < 64)
        ) {
          r += 0.01;
        }
        addNeutralNear(s, 'castle', cx + cos(a) * w * r, cy + sin(a) * h * r, 200);
      }
    } else if (parts.castles) {
      for (const a of parts.castles) {
        let r = 0.3;
        let p: Point; // inland from the middle, as far as a castle needs
        do p = pointTowards(s)(a, (r += 0.01));
        while (
          r < 0.7 &&
          (deep(s, ...p) ||
            shoreDist(s, ...p) < 105 ||
            s.structs.some((b) => b.k === 'castle' && lengthOf(b.x - p[0], b.y - p[1]) < 330))
        );
        addNeutralNear(s, 'castle', ...p, 200);
      }
    } else addNeutralNear(s, 'castle', cx, cy, 260);
    for (let i = 0; i < n; i++) {
      if (parts.posts?.[i]) {
        addNeutralNear(s, 'barracks', ...parts.posts[i], 260);
        continue;
      }
      const a = a0 + ((i + 0.5) * TAU) / n;
      addNeutralNear(s, 'barracks', cx + cos(a) * w * 0.26, cy + sin(a) * h * 0.26, 260);
    }
  }
  if (F.heart === 'peak' && RULES.hill.on) {
    const r = 150 + n * 7;
    const a = rnd(s) * TAU;
    s.hills.push([Math.round(cx), Math.round(cy), r]);
    for (let i = 0; i < 3; i++) {
      s.hills.push(
        ...placeForm(
          [[r * 0.78, 0, r * (0.5 + rnd(s) * 0.12)]],
          cx,
          cy,
          cos(a + (i * TAU) / 3),
          sin(a + (i * TAU) / 3),
        ),
      );
    }
  }
  if (F.heart === 'wildwood' && RULES.wood.on) {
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
    }
  } // a clearing in the middle, for the castle
  const flood = (c: Circle) => s.lakes.push(lakeOutline(s, c[0], c[1], c[2] / 1.12, 0.06)); // [x, y, r] is the room a lake may take up
  if (RULES.water.lakes) {
    for (let k = A.lakes - (A.ponds && n > 5 ? 1 : 0); k > 0; k--) {
      growForEveryone(s, a0, 'lake', A.ponds ? pondGrowth : lakeGrowth(s, 150)).forEach(flood);
    }
  }
  // Regions, on a mixed map: one between each two bases, of two to four kinds in turn. On the continents, one to each.
  const kinds: ClimateName[] = [];
  if (mixed) {
    const all = (Object.keys(CLIMATES) as ClimateName[]).slice(1);
    for (let i = all.length - 1; i > 0; i--) {
      const j = Math.floor(rnd(s) * (i + 1));
      [all[i], all[j]] = [all[j], all[i]];
    }
    const m = n % 3 === 0 || (n % 2 && rnd(s) < 0.5) ? 3 : 2;
    for (let i = 0; i < n; i++) kinds.push(all[parts.group ? group(i) : i % m]);
    if (!parts.group && n % m === 1) kinds[n - 1] = all[2];
  }
  const each = (kind: ClimateName, times: number, f: (region: number) => void) =>
    kinds.forEach((k, i) => {
      if (k === kind) for (let j = 0; j < times; j++) f(i);
    });
  const off = parts.group ? 0 : 0.5;
  if (RULES.water.lakes) {
    each('lakes', 1, (i) => growInRegion(s, a0, i + off, 'lake', lakeGrowth(s, 230)).forEach(flood));
    each('fens', 4, (i) => growInRegion(s, a0, i + off, 'lake', pondGrowth).forEach(flood));
  }
  if (RULES.bridge.on && s.river.length) makeBridges(s, F.heart === 'moat' ? a0 : null);
  if (RULES.hill.on) {
    each('highland', 3, (i) => s.hills.push(...growInRegion(s, a0, i + off, 'hill', hillGrowth(84))));
    each('ranges', 2, (i) => s.hills.push(...growInRegion(s, a0, i + off, 'hill', hillGrowth(72, 'range'))));
    for (let k = 1 + A.hills - (n > 5 && A.hills > 0 ? 1 : 0); k > 0; k--) {
      s.hills.push(...growForEveryone(s, a0, 'hill', hillGrowth(A.hills ? 82 : 74, A.form)));
    }
  }
  if (RULES.wood.on) {
    each('forest', 4, (i) => s.woods.push(...growInRegion(s, a0, i + off, 'wood', woodGrowth(true))));
    each('fens', 2, (i) => s.woods.push(...growInRegion(s, a0, i + off, 'wood', woodGrowth(false, 'grove'))));
    for (let k = Math.max(1, (n < 3 ? 3 : n < 6 ? 2 : 1) + A.woods); k > 0; k--) {
      s.woods.push(...growForEveryone(s, a0, 'wood', woodGrowth(A.big)));
    }
  }
  const B = s.structs.filter((b) => b.k === 'base');
  s.place = [form, mixed ? 'mixed' : air];
  if (form !== 'plains' && s.structs.some((b) => quickest(s, B[0].x, B[0].y, b.x, b.y).cost >= 1e9)) {
    return create({ players, seed: seed + 7919, colors, human, teams, shape: 'plains', climate: 'meadow' });
  } // somebody is cut off: never seen, never allowed
  return s;
}
