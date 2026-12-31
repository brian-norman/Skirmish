// What is said about rooms and online wars: the one reason that has the wrong words.
import { expect, test } from 'vitest';
import { whyNotIn } from '../../../src/main/online-words.ts';

// net.ts gives up with `none` when this copy of the game has no server. The words for that are there, but under `nowhere`.
test.fails('none says that there is no server', () => {
  expect(whyNotIn('none')).toMatch(/no server/);
});
