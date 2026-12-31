// The colours of the players, and of the page, which wears that of whoever looks at it.
import { LINES } from '../render.ts';
import { $ } from './elements.ts';

export function playerColours(mine: number, n: number) {
  return [mine, ...LINES.map((_, i) => i).filter((i) => i !== mine)].slice(0, n);
}
export function setPageColour(c: number) {
  document.documentElement.style.setProperty('--me', LINES[c].c);
  document.documentElement.style.setProperty('--on', LINES[c].on);
  $('menu').toggleAttribute('data-dark-on', LINES[c].on !== '#fff');
  $('inkName').textContent = LINES[c].name;
}
