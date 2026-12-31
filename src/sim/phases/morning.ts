// What a new day brings: worn walls, and two things to choose between.
import { rnd } from '../chance.ts';
import { emit } from '../events.ts';
import { RULES, tale } from '../rules.ts';
import type { Offer, Piece, State } from '../types.ts';
import { crumble, mendGate, mendWalls } from '../walls.ts';

/** Two things to choose between at dawn. Everyone gets the same two, and s.morrow holds the next day's so they can plan. */
function dealOffer(s: State): Offer {
  const pool: Piece[] = ['barracks', 'castle', 'wall'];
  pool.splice(Math.floor(rnd(s) * 3), 1);
  if (rnd(s) < 0.25) pool[Math.floor(rnd(s) * 2)] = 'strike';
  return pool as Offer; // three, less one
}

/** The dawn of a new day: walls wear, everyone gets walls and an offer, and gates and walls are mended for those who are due it. */
export function morning(s: State) {
  const pair = s.morrow || dealOffer(s);
  s.morrow = dealOffer(s); // nothing was announced before the first dawn, or in an older save
  if (!tale(s) || s.final !== null) crumble(s);
  for (const p of s.players) {
    if (p.alive) {
      if (s.final === null) p.inv.wall += RULES.dailyWalls;
      p.offer = [...pair];
      if (p.stand) mendGate(s, p.id);
      if (p.mends && (s.final === null || tale(s))) mendWalls(s, p); // or an endgame would never end
    }
  }
  emit(s, 'day', { day: s.day });
}
