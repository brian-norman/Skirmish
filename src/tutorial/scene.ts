// Setting the scene for a step, and looking at how it goes.
import { RULES } from '../sim.ts';
import { lengthOf, ME, places, RED } from './places.ts';
import type { Drop, PlayerId, Point, State, Struct, Troop, TroopId } from '../sim/types.ts';

// Its barracks, which the first step puts there
export const campBarracks = (s: State): Struct =>
  s.structs.find((b) => b.x === places.camp[0] && b.y === places.camp[1] - 34)!;
export const rivalBase = (s: State): Struct =>
  s.structs.find((b) => b.x === places.foe[0] && b.y === places.foe[1])!;
export const boxAround = ([x, y]: Point, r: number): Point[] => [
  [x - r, y - r],
  [x + r, y + r],
];
export const isAnyHeadingFor = (s: State, [x, y]: Point, r: number) =>
  s.troops.some((t) => t.o === ME && lengthOf(t.tx - x, t.ty - y) < r);
// Put troops on the map: a rival squad, or enough of our own that nobody gets stuck.
export function addSquad(s: State, o: PlayerId, n: number, [x, y]: Point, face?: number): TroopId[] {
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
export const gatherAtLeast = (s: State, n: number, at = places.post) => {
  const have = s.troops.filter((t) => t.o === ME && lengthOf(t.x - at[0], t.y - at[1]) < 240).length;
  if (have < n) addSquad(s, ME, n - have, [at[0], at[1] + 45]);
};
export const countNear = (s: State, [x, y]: Point, r: number) =>
  s.troops.filter((t) => t.o === ME && lengthOf(t.x - x, t.y - y) < r).length;
export const dropCrate = (s: State) => {
  const d: Drop = {
    id: s.next++,
    k: 'strike',
    x: places.crate[0],
    y: places.crate[1],
    at: s.t + RULES.supply.fall,
    capBy: -1,
    cap: 0,
  };
  s.drops = [d];
  s.ev.push({ k: 'drop', x: d.x, y: d.y, kind: d.k });
};
export const dropSiegeCrate = (s: State) => {
  s.drops = [
    {
      id: s.next++,
      k: 'siege',
      x: places.over[0],
      y: places.over[1],
      at: s.t + RULES.supply.fall,
      capBy: -1,
      cap: 0,
    },
  ];
  s.ev.push({ k: 'drop', x: places.over[0], y: places.over[1], kind: 'siege' });
};
export const giveSiegePower = (s: State) => {
  s.players[ME].siege = s.t + RULES.final.days * RULES.daySeconds;
};
export const SELECT_AND_TAP = 'Select all your troops, then tap';
export const rivalsAway = (s: State) =>
  s.troops.filter((t) => t.o === RED && lengthOf(t.tx - places.foe[0], t.ty - places.foe[1]) > 150);
export const countRivalsAway = (s: State) => rivalsAway(s).length;
export const removeRivalsAway = (s: State) => {
  const gone = new Set(rivalsAway(s));
  s.troops = s.troops.filter((t) => !gone.has(t));
};

export const isHillHeld = (s: State) => {
  const up = s.troops.filter(
    (t) => t.o === ME && lengthOf(t.tx - places.hill[0], t.ty - places.hill[1]) < 78,
  );
  const n = up.filter((t) => !t.moving && t.high).length;
  return n >= 12 || (n >= 5 && up.every((t) => !t.moving));
}; // settled on the hill, however many were sent
