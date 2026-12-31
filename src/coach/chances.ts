// What there is to do or to beware of in the war, for the cues.
import * as Sim from '../sim.ts';
import { cos, RULES, sin } from '../sim.ts';
import { nearestTo, distance, FOE, rivalTroops, baseOf, lengthOf, ME, myTroops } from './finding.ts';
import type { Piece, PlayerId, Point, State, Troop } from '../sim/types.ts';
import type { CueView } from './types.ts';

// A band of rivals on its way to something of yours, and still some way off
const goalOf = (s: State, t: Troop) =>
  s.structs.find((b) => b.o === ME && lengthOf(t.tx - b.x, t.ty - b.y) < 110);
export const raiders = (s: State) =>
  rivalTroops(s).filter((t) => {
    const b = t.moving && goalOf(s, t);
    return b && distance(t, b) > 190;
  });
// Where a wall would stop them: a straight line across their way, in front of what they are after
export function wallLineAcross(s: State): [Point, Point] | null {
  const band = raiders(s);
  const b = goalOf(s, band[0])!; // which made it one of the band
  const n = band.length;
  const dx = band.reduce((q, t) => q + t.x, 0) / n - b.x;
  const dy = band.reduce((q, t) => q + t.y, 0) / n - b.y;
  const d = lengthOf(dx, dy);
  const u = dx / d;
  const v = dy / d;
  const L = RULES.wall.length;
  for (let r = b.k === 'base' ? RULES.gate.radius + 40 : 90; r < d - 60; r += 15) {
    const x = b.x + u * r;
    const y = b.y + v * r;
    const p = (k: number): Point => [x - v * k * L, y + u * k * L]; // k: pieces from the middle
    if (
      [-1.5, -0.5, 0.5].every(
        (k) => !Sim.wallBlockedAt(s, ME, { x1: p(k)[0], y1: p(k)[1], x2: p(k + 1)[0], y2: p(k + 1)[1] }),
      )
    ) {
      return [p(-1.5), p(1.5)];
    }
  }
  return null;
}
// Open ground for a building, near what you have. A castle goes on the side the rival comes from.
export function roomFor(s: State, k: 'barracks' | 'castle') {
  const foe = baseOf(s, FOE);
  const own = s.structs.filter((b) => b.o === ME);
  const b = k === 'castle' ? nearestTo(own, foe)! : baseOf(s, ME);
  let best: Point | null = null;
  let score = 1e9;
  for (let r = 50; r < 260; r += 15) {
    for (let i = 0; i < 16; i++) {
      const x = b.x + cos((i * Math.PI) / 8) * r;
      const y = b.y + sin((i * Math.PI) / 8) * r;
      if (Sim.blockedAt(s, ME, k, x, y)) continue;
      const q = r + lengthOf(x - foe.x, y - foe.y) * (k === 'castle' ? 0.5 : -0.3);
      if (q < score) {
        score = q;
        best = [x, y];
      }
    }
  }
  return best;
}
export const buildingUnderAttack = (s: State) => s.structs.find((b) => b.o === ME && b.capBy === FOE);
export const theirBaseFalling = (s: State) =>
  s.structs.find((b) => b.k === 'base' && b.o === FOE && b.capBy === ME);
export const supplyCrate = (s: State) => s.drops.find((d) => d.k !== 'siege');
export const nearestGrey = (s: State) =>
  nearestTo(
    s.structs.filter((b) => b.o < 0 && b.capBy < 0),
    baseOf(s, ME),
  );
export const countIdle = (s: State) => myTroops(s).filter((t) => !t.moving).length;
export const siegeCrate = (s: State) => s.drops.find((d) => d.k === 'siege');
export const hasSiegePower = (s: State, o: PlayerId) => s.players[o].siege! > s.t;
// Can everyone you have take their base? A few more than they have is not enough: you arrive in a long line, at a gate, their barracks go on training, and a castle or a
// last stand gives them an extra die. Measured by first-war.test.ts, which sends everybody once when told to. The endgame makes it easier, and siege power easier still.
export function canTakeTheirBase(s: State) {
  const b = baseOf(s, FOE);
  const held =
    s.players[FOE].stand ||
    s.structs.some((c) => c.k === 'castle' && c.o === FOE && distance(c, b) < RULES.castle.aura);
  const [times, more] = hasSiegePower(s, ME) ? [1.2, 6] : s.final !== null ? [2, 10] : [2.2, 22];
  return myTroops(s).length >= rivalTroops(s).length * times * (held ? 1.4 : 1) + more;
}
// A building of theirs, away from their base, with few people about
export const weakOutpost = (s: State) => {
  const b = baseOf(s, FOE);
  const free = countIdle(s);
  return nearestTo(
    s.structs.filter(
      (q) =>
        q.k !== 'base' &&
        q.o === FOE &&
        q.capBy < 0 &&
        distance(q, b) > 230 &&
        rivalTroops(s).filter((t) => lengthOf(t.x - q.x, t.y - q.y) < 200).length * 2 + 8 <= free,
    ),
    baseOf(s, ME),
  );
};
export const nearestHill = (s: State) =>
  nearestTo(
    s.hills.map((h) => ({ x: h[0], y: h[1] })),
    baseOf(s, ME),
  );
export const hasPiece = (k: Piece) => (s: State) => s.players[ME].inv[k] > 0;
export const hasPlaced = (k: Piece) => (e: CueView<unknown>) => e.s.players[ME].inv[k] < e.s.coach.n[k];
