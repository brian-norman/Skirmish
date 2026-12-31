// How much one connection may send: a steady rate, with room for a burst.

const MESSAGES_PER_SECOND = 40;
/** How many messages may come at once after a pause. */
const BURST = 80;
/** How many messages too many are only ignored. With the next one it is a flood. */
const REFUSALS_BEFORE_FLOOD = 400;

/** How much more a connection may send. */
export interface Allowance {
  /** So many messages, at the moment `countedAt`. It grows bit by bit, so it can be a fraction. */
  messages: number;
  /** In ms. */
  countedAt: number;
  /** How many messages were too many so far. */
  refused: number;
}

/** What to do with a message. flood: refuse it, and close the connection. */
export type Verdict = 'accept' | 'refuse' | 'flood';

/** What a new connection may send. */
export const fullAllowance = (now: number): Allowance => ({ messages: BURST, countedAt: now, refused: 0 });

/** May one more message come in? Counts it. */
export function countMessage(allowance: Allowance, now: number): Verdict {
  const seconds = (now - allowance.countedAt) / 1000;
  allowance.messages = Math.min(BURST, allowance.messages + seconds * MESSAGES_PER_SECOND);
  allowance.countedAt = now;
  if (allowance.messages >= 1) {
    allowance.messages--;
    return 'accept';
  }
  allowance.refused++;
  return allowance.refused > REFUSALS_BEFORE_FLOOD ? 'flood' : 'refuse';
}
