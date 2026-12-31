// Letters that are still to be sent. A copy of a war is many of them, and the relay closes a connection that sends too much at once.
import type { Letter, PersonId } from '../protocol.ts';
import type { Room } from '../relay-client.ts';

/** How many letters may go out in a second. */
const LETTERS_PER_SECOND = 20;
/** How many may go out at once after a pause. */
const MOST_AT_ONCE = 20;

const outbox = {
  letters: [] as [to: PersonId, letter: Letter][],
  /** How many may go out now. */
  credit: MOST_AT_ONCE,
};

/** Puts letters to somebody in the place of those they have not been sent yet. */
export function replaceLetters(to: PersonId, letters: Letter[]): void {
  const toOthers = outbox.letters.filter(([receiver]) => receiver !== to);
  outbox.letters = [...toOthers, ...letters.map((letter): [PersonId, Letter] => [to, letter])];
}

/** Drops everything that has not been sent. */
export function emptyOutbox(): void {
  outbox.letters = [];
}

/** So many seconds have passed: more letters may go out. */
export function earnCredit(elapsed: number): void {
  outbox.credit = Math.min(MOST_AT_ONCE, outbox.credit + elapsed * LETTERS_PER_SECOND);
}

/** Sends as many letters as may go out now. */
export function sendLetters(room: Room): void {
  while (outbox.credit >= 1) {
    const next = outbox.letters.shift();
    if (!next) return;
    outbox.credit--;
    room.post(...next);
  }
}
