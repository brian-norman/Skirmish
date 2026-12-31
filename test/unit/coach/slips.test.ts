// What to say when something else happened than the learner meant.
import { expect, test } from 'vitest';
import { slip } from '../../../src/coach.ts';
import type { SlipKind } from '../../../src/coach.ts';

const gather = { id: 'gather' };
const all = { id: 'send', all: true };
const other = { id: 'look' };

test.each([
  ['spot', 0, { id: 'build', tray: 'barracks' }, 'Water. Try the dotted ring.'],
  ['spot', 0, { id: 'strike', tray: 'strike' }, 'Water. Try another place.'],
  ['off', 5, other, 'That is off the map'],
  ['free', 0, all, 'You let your troops go'],
  ['tap', 0, gather, 'Nearly! Keep your finger down'],
  ['drag', 0, gather, 'Dragging moves the map'],
] as const)('a slip of kind %s with %d picked up is answered', (kind: SlipKind, sel, card, words) => {
  expect(slip(kind, { sel, touch: true }, card, 'Water')).toContain(words);
});

test.each([
  ['free', 5, all],
  ['tap', 5, gather],
  ['tap', 0, other],
  ['drag', 0, all],
] as const)('a slip of kind %s with %d picked up needs no words then', (kind: SlipKind, sel, card) => {
  expect(slip(kind, { sel, touch: true }, card)).toBe('');
});
