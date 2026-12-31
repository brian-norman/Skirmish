// The answer to what cannot be done.
import type { SlipKind } from '../coach/types.ts';
import { Music } from '../music.ts';
import { buzz } from './haptics.ts';
import { noteSlip } from './lesson-card.ts';

/** Two short buzzes, in milliseconds: on, off and on. */
const NO = [10, 40, 10];

/** Says no, in the ear and in the hand, and on the card to somebody who is learning. why: for a `spot`, why the piece cannot be there. */
export function refuse(slip: SlipKind, why?: string) {
  noteSlip(slip, why);
  Music.touch('no');
  buzz(NO);
}
