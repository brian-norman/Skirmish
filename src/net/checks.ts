// Reading what came from outside, from another page or out of the browser's storage. It can be anything.
import { STEPS_PER_TURN } from './limits.ts';

/** How long a name may be, in letters. */
const LONGEST_NAME = 14;
/** The highest that a turn, or the number of a command, can be. */
const HIGHEST_COUNT = 1e8;

/**
 * A name as it is shown: in one line, and not too long.
 * Trusted: that `value` can be made a text. It throws for an object whose `toString` is no function, and JSON can hold one.
 */
export const cleanName = (value: unknown): string =>
  String(value ?? '')
    .replace(/[\p{C}\p{Z}]+/gu, ' ')
    .trim()
    .slice(0, LONGEST_NAME);

/** Is this a whole number from `lowest` to `highest`? */
export const isWholeNumber = (value: unknown, lowest: number, highest: number): value is number =>
  typeof value === 'number' && Number.isInteger(value) && value >= lowest && value <= highest;

/** The value, if it is a whole number from `lowest` to `highest`, and otherwise something else. */
export const wholeNumberOr = <Other>(value: unknown, lowest: number, highest: number, other: Other) =>
  isWholeNumber(value, lowest, highest) ? value : other;

/** Is this a number that is counted up during a war? */
export const isCount = (value: unknown): value is number => isWholeNumber(value, 0, HIGHEST_COUNT);

/** Is this how many steps of a turn can be done while it is being played? */
export const isStepCount = (value: unknown): boolean => isWholeNumber(value, 0, STEPS_PER_TURN - 1);

/** How long something is as JSON, in letters. */
export const lettersIn = (value: unknown): number => JSON.stringify(value).length;
