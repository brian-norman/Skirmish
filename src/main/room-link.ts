// The code of a room, and the link that carries it to friends. Nothing here touches the page.

/** How many letters a code has. The same as in net/limits.ts, which the page does not import: it only knows net.ts. */
export const CODE_LENGTH = 4;

/** The address of the page with the code of a room filled in. */
export const linkToRoom = ({ origin, pathname }: Pick<Location, 'origin' | 'pathname'>, code: string) =>
  `${origin}${pathname}#${code}`;

/** The code in the part of a link after the page, if it is one. Codes have no I and no O, which look like numbers. */
export function codeInLink(hash: string): string | null {
  const code = hash.slice(1).toUpperCase();
  return /^[A-HJ-NP-Z]{4}$/.test(code) ? code : null;
}

/** What somebody typed as a code, with only the letters in it, all of them capitals. */
export const lettersOfCode = (typed: string): string => typed.toUpperCase().replace(/[^A-Z]/g, '');
