// The colours of the players, and of the page, which wears that of whoever looks at it.
import { LINES } from '../render.ts';
import { $ } from './elements.ts';

/** The colours of `n` players, as places in `LINES`: ours first, then the others in order. */
export function playerColours(mine: number, n: number) {
  return [mine, ...LINES.map((_, i) => i).filter((i) => i !== mine)].slice(0, n);
}

/** Has the page wear this colour, which is a place in `LINES`. */
export function setPageColour(c: number) {
  document.documentElement.style.setProperty('--me', LINES[c].c);
  document.documentElement.style.setProperty('--on', LINES[c].on);
  $('menu').toggleAttribute('data-dark-on', LINES[c].on !== '#fff');
  $('inkName').textContent = LINES[c].name;
}
