// What a new day brings: worn walls, and two things to choose between.
import { rnd } from '../chance.ts';
import { emit } from '../events.ts';
import { RULES, tale } from '../rules.ts';
import type { Offer, Piece, State } from '../types.ts';
import { crumble, mendGate, mendWalls } from '../walls.ts';

/** How often an offer has an airstrike in it. */
const STRIKE_CHANCE = 0.25;

/** Two things to choose between at dawn. Everyone gets the same two, and s.morrow holds the next day's so they can plan. */
function dealOffer(s: State): Offer {
  const pieces: Piece[] = ['barracks', 'castle', 'wall'];
  pieces.splice(Math.floor(rnd(s) * 3), 1);
  if (rnd(s) < STRIKE_CHANCE) pieces[Math.floor(rnd(s) * 2)] = 'strike';
  return pieces as Offer; // three, less one
}

/** The dawn of a new day: walls wear, everyone gets walls and an offer, and gates and walls are mended for those who are due it. Emits `day`. */
export function morning(s: State) {
  const offer = s.morrow || dealOffer(s); // nothing was announced before the first dawn, or in an older save
  s.morrow = dealOffer(s);
  if (!tale(s) || s.final !== null) crumble(s);
  for (const player of s.players) {
    if (!player.alive) continue;
    if (s.final === null) player.inv.wall += RULES.dailyWalls;
    player.offer = [...offer];
    if (player.stand) mendGate(s, player.id);
    if (player.mends && (s.final === null || tale(s))) mendWalls(s, player); // or an endgame would never end
  }
  emit(s, 'day', { day: s.day });
}
