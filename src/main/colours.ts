// The colours of the players, and of the page, which wears that of whoever looks at it.
import { LINES } from '../render.ts';
import { $ } from './elements.ts';
import { coloursFor } from './player-colours.ts';

/** The colours of this many players, as places in `LINES`: ours first, then the others in order. */
export const playerColours = (mine: number, players: number) => coloursFor([mine], players, LINES.length);

/** The colour of text on most colours. On the others, which are light, it is dark. */
const WHITE = '#fff';

/** Has the page wear this colour, which is a place in `LINES`. */
export function setPageColour(colour: number) {
  const line = LINES[colour];
  const { style } = document.documentElement;
  style.setProperty('--me', line.c);
  style.setProperty('--on', line.on);
  $('menu').toggleAttribute('data-dark-on', line.on !== WHITE);
  $('inkName').textContent = line.name;
}
