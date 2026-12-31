// Looking at values that came from the network. They can be anything, so each of these takes `unknown`, and says what it found as a type.

/** A number without a fraction, however large. */
export const isInteger = (value: unknown): value is number => Number.isInteger(value);

/** A whole number from `lowest` to `highest`, both included. */
export const isWholeNumber = (value: unknown, lowest: number, highest: number): value is number =>
  isInteger(value) && value >= lowest && value <= highest;

/** A text of so many letters at most. */
export const isTextUpTo = (value: unknown, longest: number): value is string =>
  typeof value === 'string' && value.length <= longest;

/** An object that is no list. */
export const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null && !Array.isArray(value);
