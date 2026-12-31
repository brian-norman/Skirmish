// How one computer plays: a temper is dealt here, and its mind and its temper are laid over its level.
import { rnd } from '../sim.ts';
import { LEVELS } from './levels.ts';
import { MINDS } from './minds.ts';
import { TEMPERS } from './tempers.ts';
import type { Piece, Player, State } from '../sim/types.ts';
import type { Brain, Temper } from './types.ts';

// Deal a temper to a computer that has none (nor a mind, but for a whole level as a mind, as the lab has), one nobody else has if there is any left.
export function dealTemper(s: State, p: Player) {
  if ((p.mind && !MINDS[p.mind]?.temper) || Object.hasOwn(TEMPERS, p.temper!)) return; // no temper is not in there either
  const all = Object.keys(TEMPERS);
  const left = all.filter((k) => !s.players.some((q) => q.temper === k));
  const from = left.length ? left : all;
  p.temper = from[Math.floor(rnd(s) * from.length)];
}
export function withTemper(V: Brain, T: Temper): Brain {
  const L = {
    ...V,
    likes: T.likes,
    sly: T.sly,
    mass: T.mass ?? V.mass,
    saves: T.saves,
    lay: T.lay,
    act: T.act,
    first: T.first,
    shy: T.shy,
    raids: T.raids,
    near: T.near,
    haul: T.haul,
    rob: T.rob,
    want: { ...V.want },
  };
  for (const k of ['nerve', 'share', 'fronts', 'lurk', 'loot'] as const) {
    if (T[k] !== undefined) L[k] = (V[k] || 0) * T[k];
  }
  if (T.guard) L.guard = Math.max(V.guard - 6, Math.round(V.guard * T.guard));
  L.firstRaid = V.firstRaid * (T.early ?? 1) + (T.from || 0);
  L.share = Math.min(0.95, L.share);
  for (const k in T.want) L.want[k as Piece] = (L.want[k as Piece] || 0) + T.want[k as Piece]!; // the keys of a `Taste` are pieces
  return L;
}

// How sharp a campaign foe is: 1 thinks like normal, 1.3 like hard, 0.7 like easy, and anything between
export function withSharpness(L: Brain, k: number): Brain {
  const { easy, hard } = LEVELS;
  const normal = { ...LEVELS.normal, ...LEVELS.normal.mission };
  const w = Math.max(-1, Math.min(1, (k - 1) / 0.3));
  const to = w < 0 ? easy : { ...hard, ...hard.mission };
  const o = { ...L };
  for (const n of ['think', 'aim', 'crowd'] as const) o[n] = normal[n] + (to[n] - normal[n]) * Math.abs(w);
  return o;
}
