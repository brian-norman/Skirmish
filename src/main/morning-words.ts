// What the morning says: what everybody receives, and what the cards offer. Knows nothing of the page.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Piece, PlayerId, State } from '../sim/types.ts';
import { KIT } from './pieces.ts';

/** What a card is called. Walls come several at a time. */
export const cardName = (piece: Piece): string =>
  piece === 'wall' ? `${RULES.wallBundle} walls` : KIT[piece].name;

/** Whether some walls of this player are too far from a base to keep their strength. */
const hasLooseWalls = (s: State, seat: PlayerId) =>
  s.walls.some((wall) => wall.o === seat && !Sim.rings(s, wall));

/** What everybody receives this morning, and what they should know about their walls. */
export function giftFor(s: State, seat: PlayerId): string {
  // An endgame that began with this very morning came after the walls were handed out.
  const beginsToday = s.final !== null && s.final >= s.day * RULES.daySeconds;
  if (s.final !== null && !beginsToday) return 'The endgame: no free walls, and those standing crumble.';
  const walls = `You receive ${RULES.dailyWalls} walls.`;
  if (Sim.tale(s)) return walls;
  if (RULES.final.on) {
    // The endgame comes on this day at the latest.
    const daysLeft = RULES.final.late - s.day;
    if (beginsToday || daysLeft === 0) return `${walls} The endgame begins today.`;
    if (daysLeft === 1) {
      return `${walls} The endgame begins tomorrow: walls will crumble and takeovers go twice as fast.`;
    }
  }
  return hasLooseWalls(s, seat) ? `${walls} Walls away from a base lose a third of their strength.` : walls;
}
