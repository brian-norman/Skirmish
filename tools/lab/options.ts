// Reading the command line of an instrument.

/** What follows `--name` on the command line, which is taken out of `args`. `otherwise` when it is not there. */
export function takeOption(args: string[], name: string, otherwise: string): string {
  const index = args.indexOf(`--${name}`);
  return index < 0 ? otherwise : args.splice(index, 2)[1];
}

/** The parts of a list such as `2,4`, without the empty ones. */
export const listOf = (text: string) => text.split(',').filter(Boolean);

/** Sets something deep inside: `setDeep(LEVELS, 'hard.want.castle', 1)`. False, and nothing is set, when there is no such thing. */
export function setDeep(settings: object, name: string, value: unknown): boolean {
  const keys = name.split('.');
  const last = keys.pop()!; // there is always one, even in ''
  const owner = valueAt(settings, keys);
  if (!isObject(owner) || !(last in owner)) return false;
  owner[last] = value;
  return true;
}

/** What is at the end of these keys, or undefined. */
export const valueAt = (settings: unknown, keys: string[]): unknown =>
  keys.reduce((inner, key) => (isObject(inner) ? inner[key] : undefined), settings);

/** Can this have keys? */
const isObject = (value: unknown): value is Record<string, unknown> =>
  typeof value === 'object' && value !== null;
