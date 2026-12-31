// What the pieces that players build with are called, and what they do, for the tray and the morning cards.
import { RULES } from '../sim.ts';
import type { Piece } from '../sim/types.ts';

/** What each piece is called, and what a card says about it. */
export const KIT: Record<Piece, { name: string; about: string }> = {
  barracks: { name: 'Barracks', about: `Trains a troop every ${RULES.barracks.spawnHours} hours` },
  castle: { name: 'Castle', about: 'Nearby troops roll an extra die and keep the best' },
  wall: { name: 'Walls', about: 'Your troops walk through. Rivals must break them' },
  strike: { name: 'Airstrike', about: 'Hits half of everyone in the ring, yours too. Flattens walls' },
};
