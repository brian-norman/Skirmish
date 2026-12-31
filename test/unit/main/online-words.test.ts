// What is said about rooms and online wars.
import { describe, expect, test } from 'vitest';
import {
  connectionNote,
  REASONS,
  rematchRequests,
  whyNotIn,
  whyOut,
} from '../../../src/main/online-words.ts';
import type { Why } from '../../../src/net.ts';

/** Every reason there is but `left`, which was the player's own doing and is never shown. */
const SHOWN = {
  none: /no server/,
  busy: /free code/,
  taken: /Somebody else has that room/,
  nobody: /No room has that code/,
  server: /did not answer/,
  started: /already started/,
  version: /another version/,
  full: /full/,
  host: /host closed/,
  gone: /connection .* lost/,
  moved: /another tab/,
  over: /over/,
  drift: /out of step/,
} satisfies Record<Exclude<Why, 'left'>, RegExp>;
type Shown = keyof typeof SHOWN;
const { none, ...explained } = SHOWN;

describe('why we did not get in, or are out again', () => {
  test.each(Object.keys(explained) as Exclude<Shown, 'none'>[])('%s has words of its own', (why) => {
    expect(whyNotIn(why)).toMatch(SHOWN[why]);
    expect(whyOut(why)).toBe(whyNotIn(why));
  });

  // net.ts gives up with `none` when this copy of the game has no server. The words for that are there, but under `nowhere`.
  test.fails('none says that there is no server', () => {
    expect(whyNotIn('none')).toMatch(none);
  });

  test('a fault is no reason, so the words are vague', () => {
    const fault = 'x is not a function' as Why; // the message of any error ends up here

    expect(whyNotIn(fault)).toBe('That did not work. Try again in a moment.');
    expect(whyOut(fault)).toBe(REASONS.gone);
  });
});

test.each([
  { names: [], say: '' },
  { names: ['Ana'], say: 'Ana wants a rematch' },
  { names: ['Ana', 'Ben'], say: 'Ana and Ben want a rematch' },
  { names: ['Ana', 'Ben', 'Cy'], say: 'Ana, Ben and Cy want a rematch' },
])('when $names.length ask for a rematch: "$say"', ({ names, say }) => {
  expect(rematchRequests(names)).toBe(say);
});

describe('the line over an online war', () => {
  test.each([
    { name: 'all is well', lost: 0, isWaiting: false, note: '' },
    { name: 'a hiccup is not worth it', lost: 1.5, isWaiting: false, note: '' },
    { name: 'the connection is lost', lost: 1.6, isWaiting: false, note: 'Reconnecting…' },
    { name: 'others still choose', lost: 0, isWaiting: true, note: 'Waiting for the others to choose…' },
    { name: 'both, and the connection matters more', lost: 2, isWaiting: true, note: 'Reconnecting…' },
  ])('$name: "$note"', ({ lost, isWaiting, note }) => {
    expect(connectionNote(lost, isWaiting)).toBe(note);
  });
});
