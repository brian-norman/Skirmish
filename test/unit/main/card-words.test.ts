// How long a card stays, and its dots.
import { describe, expect, test } from 'vitest';
import { isUnread, progressDots, secondsToRead } from '../../../src/main/card-words.ts';

test.each([
  ['Stay.', 2.35],
  ['Hold the ring until it opens', 4.1],
])('%j takes %d seconds to read', (text, seconds) => {
  expect(secondsToRead(text)).toBeCloseTo(seconds);
});

describe('isUnread', () => {
  const said = 'Stay on top.'; // three words, 3.05 seconds

  test.each([
    ['one that explains, just now', { plain: true, had: 0, said }, true],
    ['one that explains, a moment too short', { plain: true, had: 3, said }, true],
    ['one that explains, for long enough', { plain: true, had: 3.1, said }, false],
    ['one that asks for something', { plain: false, had: 0, said }, false],
    ['one that has said nothing yet', {}, false],
  ])('%s', (_, card, unread) => {
    expect(isUnread(card)).toBe(unread);
  });
});

test.each([
  [0, '<i class="now"></i><i class=""></i><i class=""></i>'],
  [1, '<i class="on"></i><i class="now"></i><i class=""></i>'],
  [3, '<i class="on"></i><i class="on"></i><i class="on"></i>'],
])('the dots at step %d of three', (step, html) => {
  expect(progressDots(step, 3)).toBe(html);
});
