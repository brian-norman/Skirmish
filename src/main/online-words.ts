// What the page says about rooms and online wars, in words. Nothing here touches the page.
import type { Why } from '../net.ts';

/** Why it did not work out, for each `Why` of net.ts and what else can go wrong. */
export const REASONS: Record<Exclude<Why, 'left' | 'none'> | 'wait' | 'nowhere', string> &
  Partial<Record<Why, string>> = {
  over: 'That war is over.',
  nobody: 'No room has that code right now. Check it with the host.',
  wait: 'No room has that code right now. Check it, or wait here: you join as soon as the host is back.',
  started: 'That war has already started.',
  full: 'That room is full.',
  host: 'The host closed the room.',
  gone: 'The connection to the room was lost.',
  busy: 'Could not find a free code. Try again.',
  server:
    "The game server did not answer. Try again in a moment. If this keeps happening, it may have used up today's free limit.",
  moved: 'You are in this room in another tab.',
  taken: 'Somebody else has that room now. Host a new one.',
  drift: 'This device kept falling out of step with the others.',
  version:
    'That room is running another version of the game. Reload this page, and ask the host to do the same.',
  nowhere: 'This copy of the game has no server behind it, so it can only be played solo.',
};

/** Why we did not get into a room. why: also the message of a fault, which has no line in `REASONS`. */
export const whyNotIn = (why: Why): string => REASONS[why] || 'That did not work. Try again in a moment.';

/** Why we are out of a room or a war. */
export const whyOut = (why: Why): string => REASONS[why] || REASONS.gone;

/** Who wants to play again, by their names. Empty when nobody does. */
export function rematchRequests(names: string[]): string {
  if (!names.length) return '';
  if (names.length === 1) return `${names[0]} wants a rematch`;
  return `${names.slice(0, -1).join(', ')} and ${names.at(-1)} want a rematch`;
}

/** A connection that is lost for this many seconds is worth a line. Shorter, nobody has noticed. */
const WORTH_A_LINE = 1.5;

/** The line over an online war, or '' when all is well. secondsLost: how long we have been out of touch. isWaiting: others still choose a card. */
export function connectionNote(secondsLost: number, isWaiting: boolean): string {
  if (secondsLost > WORTH_A_LINE) return 'Reconnecting…';
  return isWaiting ? 'Waiting for the others to choose…' : '';
}
