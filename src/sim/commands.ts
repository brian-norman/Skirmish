// What players can do. The only way for a person, a computer or the network to change a war.
import { emit } from './events.ts';
import { cos, lengthOf, sin } from './exact-math.ts';
import { ashore } from './ground/deep-water.ts';
import { setRoute } from './ground/ways.ts';
import { concede } from './phases/knock-out.ts';
import { blockedAt, offMap, structAt, wallBlockedAt } from './placement.ts';
import { RULES } from './rules.ts';
import { addStruct, addWall } from './things.ts';
import type { Bomb, OrderResult, Piece, PlayerId, Segment, State, Struct, TroopId, Wall } from './types.ts';

/** Puts a building or an airstrike from somebody's tray on the map. Returns it, or null when they may not. */
export function place(s: State, pid: PlayerId, k: 'barracks' | 'castle', x: number, y: number): Struct | null;
export function place(s: State, pid: PlayerId, k: Piece, x: number, y: number): Struct | Bomb | null;
export function place(s: State, pid: PlayerId, k: Piece, x: number, y: number): Struct | Bomb | null {
  const p = s.players[pid];
  if (!p.alive || !(p.inv[k] > 0) || k === 'wall' || blockedAt(s, pid, k, x, y)) return null;
  p.inv[k]--;
  if (k === 'strike') {
    const m: Bomb = { id: s.next++, o: pid, x, y, at: s.t + RULES.strike.delay };
    s.bombs.push(m);
    emit(s, 'aim', { x, y, o: pid });
    return m;
  }
  const b = addStruct(s, k, pid, x, y);
  emit(s, 'build', { x, y, o: pid });
  return b;
}

/** Puts a piece of wall from somebody's tray on the map. Returns it, or null when they may not. */
export function placeWall(s: State, pid: PlayerId, seg: Segment): Wall | null {
  const p = s.players[pid];
  if (!p.alive || p.inv.wall < 1 || wallBlockedAt(s, pid, seg)) return null;
  p.inv.wall--;
  return addWall(s, pid, seg.x1, seg.y1, seg.x2, seg.y2);
}

/**
 * Send troops somewhere. They fan out in a tidy disc around the spot, or a ring around a building.
 * Ids of somebody else's troops, or of nobody, are passed over.
 */
export function order(s: State, pid: PlayerId, ids: Iterable<TroopId>, x: number, y: number): OrderResult {
  const set: Set<TroopId> = ids instanceof Set ? ids : new Set(ids);
  const b = structAt(s, x, y);
  if (b) {
    x = b.x;
    y = b.y;
  }
  const r0 = b ? RULES[b.k].r + 10 : 0;
  const list = s.troops
    .filter((t) => t.o === pid && set.has(t.id))
    .sort((p, q) => lengthOf(p.x - x, p.y - y) - lengthOf(q.x - x, q.y - y));
  list.forEach((t, i) => {
    const r = Math.sqrt(r0 * r0 + i * 58);
    const a = i * 2.39996;
    t.tx = Math.max(8, Math.min(s.w - 8, x + cos(a) * r));
    t.ty = Math.max(8, Math.min(s.h - 8, y + sin(a) * r));
    [t.tx, t.ty] = ashore(s, t.tx, t.ty);
    t.moving = true;
    t.wp = null;
    t.best = 1e9;
    t.stuck = 0;
    t.wait = 0;
    setRoute(s, t);
  });
  return { x, y, n: list.length };
}

/** Takes the first (0) or the second (1) of what somebody is offered this morning. */
export function choose(s: State, pid: PlayerId, i: 0 | 1): undefined {
  const p = s.players[pid];
  if (!p.offer) return;
  const k = p.offer[i];
  p.inv[k] += k === 'wall' ? RULES.wallBundle : 1;
  p.offer = null;
}

/** Is each of these an ordinary number, small enough to be a place on a map? */
const areNumbers = (...v: unknown[]) =>
  v.every((n) => typeof n === 'number' && Number.isFinite(n) && Math.abs(n) < 1e5);

/**
 * One door for every command, from a finger or from the network. Trust nothing that comes in: what passes the checks is a `Command`.
 * Returns something true when it did something, but for the morning's choice.
 */
export function apply(
  s: State,
  pid: PlayerId,
  c: unknown,
): OrderResult | Struct | Bomb | true | null | undefined {
  if (!Array.isArray(c) || !s.players[pid]) return null;
  const [k, ...v]: unknown[] = c; // below, `as number` is for what `num` has just looked at
  if (k === 'go' && areNumbers(v[0], v[1]) && !offMap(s, v[0] as number, v[1] as number)) {
    return order(
      s,
      pid,
      v[2] === '*' ? s.troops.filter((t) => t.o === pid).map((t) => t.id) : unpack(v[2]),
      v[0] as number,
      v[1] as number,
    );
  }
  if (
    k === 'put' &&
    (v[0] === 'barracks' || v[0] === 'castle' || v[0] === 'strike') &&
    areNumbers(v[1], v[2])
  ) {
    return place(s, pid, v[0], v[1] as number, v[2] as number);
  }
  if (k === 'wall' && Array.isArray(v[0])) {
    for (const w of v[0].slice(0, 60)) {
      if (
        Array.isArray(w) &&
        w.length === 4 &&
        areNumbers(...w) &&
        lengthOf(w[2] - w[0], w[3] - w[1]) < RULES.wall.length * 1.1 &&
        lengthOf(w[2] - w[0], w[3] - w[1]) > 8
      ) {
        placeWall(s, pid, { x1: w[0], y1: w[1], x2: w[2], y2: w[3] });
      }
    }
    return true;
  }
  if (k === 'yield') return concede(s, pid);
  if (k === 'pick' && (v[0] === 0 || v[0] === 1)) return choose(s, pid, v[0]);
  return null;
}

/** Troop ids as base-36 gaps: a few hundred fit in one small message. */
export const pack = (ids: Iterable<TroopId>): string => {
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

/** The troop ids in a message made by `pack`. Whatever makes no sense in it gives ids that nobody has, or none. */
export const unpack = (t: unknown): TroopId[] => {
  let p = 0;
  return typeof t === 'string'
    ? t
        .slice(0, 4000)
        .split('.')
        .map((x) => (p += parseInt(x, 36) || 0))
    : [];
};
