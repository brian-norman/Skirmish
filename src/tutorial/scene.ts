// Setting the scene for a step, and looking at how it goes.
import { RULES } from '../sim.ts';
import { hyp, ME, P, RED } from './places.ts';
import type { Drop, PlayerId, Point, State, Struct, Troop, TroopId } from '../sim/types.ts';

// Its barracks, which the first step puts there
const camp = (s: State): Struct => s.structs.find((b) => b.x === P.camp[0] && b.y === P.camp[1] - 34)!;
const red = (s: State): Struct => s.structs.find((b) => b.x === P.foe[0] && b.y === P.foe[1])!;
const near = ([x, y]: Point, r: number): Point[] => [
  [x - r, y - r],
  [x + r, y + r],
];
const heading = (s: State, [x, y]: Point, r: number) =>
  s.troops.some((t) => t.o === ME && hyp(t.tx - x, t.ty - y) < r);
// Put troops on the map: a rival squad, or enough of our own that nobody gets stuck.
function squad(s: State, o: PlayerId, n: number, [x, y]: Point, face?: number): TroopId[] {
  const proto = s.troops.find((t) => t.o === ME)!; // `care` sends more long before the last one falls
  const out: TroopId[] = [];
  for (let i = 0; i < n; i++) {
    const X = x + Math.cos(i * 2.4) * Math.sqrt(i * 58);
    const Y = y + Math.sin(i * 2.4) * Math.sqrt(i * 58);
    const t: Troop = {
      ...proto,
      id: s.next++,
      o,
      x: X,
      y: Y,
      px: X,
      py: Y,
      tx: X,
      ty: Y,
      a: face ?? proto.a,
      moving: false,
      wp: null,
      wall: 0,
      wait: 0,
      run: 0,
    };
    s.troops.push(t);
    out.push(t.id);
  }
  return out;
}
const muster = (s: State, n: number, at = P.post) => {
  const have = s.troops.filter((t) => t.o === ME && hyp(t.x - at[0], t.y - at[1]) < 240).length;
  if (have < n) squad(s, ME, n - have, [at[0], at[1] + 45]);
};
const mine = (s: State, [x, y]: Point, r: number) =>
  s.troops.filter((t) => t.o === ME && hyp(t.x - x, t.y - y) < r).length;
const crate = (s: State) => {
  const d: Drop = {
    id: s.next++,
    k: 'strike',
    x: P.crate[0],
    y: P.crate[1],
    at: s.t + RULES.supply.fall,
    capBy: -1,
    cap: 0,
  };
  s.drops = [d];
  s.ev.push({ k: 'drop', x: d.x, y: d.y, kind: d.k });
};
const bring = (s: State) => {
  s.drops = [
    {
      id: s.next++,
      k: 'siege',
      x: P.over[0],
      y: P.over[1],
      at: s.t + RULES.supply.fall,
      capBy: -1,
      cap: 0,
    },
  ];
  s.ev.push({ k: 'drop', x: P.over[0], y: P.over[1], kind: 'siege' });
};
const besiege = (s: State) => {
  s.players[ME].siege = s.t + RULES.final.days * RULES.daySeconds;
};
const pick = 'Select all your troops, then tap';
const strays = (s: State) =>
  s.troops.filter((t) => t.o === RED && hyp(t.tx - P.foe[0], t.ty - P.foe[1]) > 150);
const reds = (s: State) => strays(s).length;
const clear = (s: State) => {
  const gone = new Set(strays(s));
  s.troops = s.troops.filter((t) => !gone.has(t));
};

const atop = (s: State) => {
  const up = s.troops.filter((t) => t.o === ME && hyp(t.tx - P.hill[0], t.ty - P.hill[1]) < 78);
  const n = up.filter((t) => !t.moving && t.high).length;
  return n >= 12 || (n >= 5 && up.every((t) => !t.moving));
}; // settled on the hill, however many were sent

export {
  camp,
  red,
  near,
  heading,
  squad,
  muster,
  mine,
  crate,
  bring,
  besiege,
  pick,
  strays,
  reds,
  clear,
  atop,
};
