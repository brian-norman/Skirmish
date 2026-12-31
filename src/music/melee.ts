// The noise of battle. A melee is a few clashes from its nearest corners, spread over the half second between rounds of dice: all of its blows
// together would only be a roar.
import type { SeenEvent } from '../seen.ts';
import type { PlayerId } from '../sim/types.ts';
import { hear } from './ear.ts';
import type { Frame } from './ear.ts';
import { arrivalFrom, mayRepeat } from './hearing.ts';
import type { EventKind } from '../sim/types.ts';

/** The noises of a melee: which event makes each, and how many are heard at once at most. */
const BLOWS: { event: EventKind; noise: 'clash' | 'fallen' | 'chip'; most: number }[] = [
  { event: 'duel', noise: 'clash', most: 4 },
  { event: 'die', noise: 'fallen', most: 2 },
  { event: 'hit', noise: 'chip', most: 3 },
];
/** Seconds between two of them, and how much later each may be by chance. */
const APART = 0.09;
const JITTER = 0.06;
/** A corner of the melee from which less than this would arrive is not heard. */
const TOO_FAR = 0.2;
/** What a duel between others counts for the music, when one of yours counts 1. */
const OTHERS_DUEL = 0.25;

/** How loud each blow of a melee is, by how many there are. */
export const loudnessOfMany = (blows: number): number => Math.min(1.5, 0.75 + blows * 0.05);

/** Lets the melee of this frame be heard. */
export function hearMelee(frame: Frame): void {
  const { s, ear, ears } = frame;
  for (const { event: kind, noise, most } of BLOWS) {
    const blows = s.ev.filter((event) => event.k === kind);
    if (!blows.length || !mayRepeat(noise, ear.now, ear.heardAt.get(noise))) continue;
    const loud = loudnessOfMany(blows.length);
    const nearest = blows
      .map(({ x = 0, y = 0 }) => ({ x, y, volume: arrivalFrom(ears, x, y).v }))
      .sort((a, b) => b.volume - a.volume)
      .slice(0, most);
    nearest.forEach(({ x, y, volume }, i) => {
      if (i) ear.heardAt.delete(noise); // these belong together, so the first does not hush the others
      if (volume > TOO_FAR) hear(frame, noise, x, y, { loud, late: i * APART + Math.random() * JITTER });
    });
  }
}

/** Whether `me` fights in this duel. */
const isIn = (event: SeenEvent, me: PlayerId | null): boolean =>
  event.k === 'duel' && (event.a[0] === me || event.b[0] === me);

/** How many duels of `me` there are in this frame. */
export const ownDuels = (events: SeenEvent[], me: PlayerId | null): number =>
  events.filter((event) => isIn(event, me)).length;

/** How much the duels of this frame count for the music. For somebody who only watches (null) all count the same. */
export function weightOfDuels(events: SeenEvent[], me: PlayerId | null): number {
  let weight = 0;
  for (const event of events) {
    if (event.k === 'duel') weight += me === null || isIn(event, me) ? 1 : OTHERS_DUEL;
  }
  return weight;
}
