// Numbers, ranges and verdicts as they stand in the reports.
import type { Aim, Range, Unit } from '../metrics.ts';
import { NO_LIMIT } from '../metrics/measures.ts';

/** How many digits after the point each unit has, and what stands behind it. */
const FORMATS: Record<Unit, { digits: number; suffix: string }> = {
  '%': { digits: 0, suffix: '%' },
  s: { digits: 0, suffix: ' s' },
  x: { digits: 2, suffix: '×' },
  min: { digits: 1, suffix: '' },
  pt: { digits: 1, suffix: '' },
  '': { digits: 1, suffix: '' },
};

/** A number with its unit, or a dash for one that nobody could work out. */
export function amount(value: number, unit: Unit) {
  if (!Number.isFinite(value)) return '-';
  const { digits, suffix } = FORMATS[unit];
  return value.toFixed(digits) + suffix;
}

/** Fills up a column with spaces. */
export const pad = (text: string, width: number) => text.padEnd(width);
/** A gap at the start of a line. */
export const indent = (width: number) => ' '.repeat(width);

/** From one number to another, with the unit once. */
export const range = ([least, most]: Range, unit: Unit) =>
  `${amount(least, unit).replace(/[%×]| s$/, '')}–${amount(most, unit)}`;

/** What something should be. */
export function aimInWords([least, most]: Aim, unit: Unit) {
  if (least <= 0) return `at most ${amount(most, unit)}`;
  return most >= NO_LIMIT ? `at least ${amount(least, unit)}` : range([least, most], unit);
}

/** The sign of a number, with a real minus. */
function signOf(value: number) {
  if (value > 0) return '+';
  return value < 0 ? '−' : '';
}
/** A change, with its sign. */
export const change = (value: number, unit: Unit) => signOf(value) + amount(Math.abs(value), unit);
/** The same with so many digits and no unit. */
export const changeInDigits = (value: number, digits = 1) => signOf(value) + Math.abs(value).toFixed(digits);

/** Is a number within its aim? */
const isInside = (value: number, [least, most]: Aim) => value >= least && value <= most;

/** Does a number meet its aim? A question mark means that more wars could change the answer: `could` is what it could really be. */
export function verdict(value: number, could: Range, aim: Aim) {
  if (isInside(value, aim)) return isInside(could[0], aim) && isInside(could[1], aim) ? 'ok    ' : 'ok?   ';
  return could[1] < aim[0] || could[0] > aim[1] ? 'MISS  ' : 'MISS? ';
}

/** Is a change clear, or could it be luck? `could` is what it could really be. */
export const isClear = ([least, most]: Range) => least > 0 || most < 0;
