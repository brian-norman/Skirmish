// An empty map with its players, from which every war begins.
import { NOBODY, RULES } from '../rules.ts';
import type { BlankOptions, State } from '../types.ts';

/** An empty map with players and nothing else, `w` wide and `h` high. It draws nothing at random. create() fills it by chance, campaign.ts by hand. */
export function blank({ players, w, h, seed = 1, colors = null, human = true }: BlankOptions): State {
  const s: State = {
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
  for (let i = 0; i < players; i++) {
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
    });
  }
  return s;
}
