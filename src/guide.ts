// The rules on one page, to look something up: opened from the menu and from the menu under the clock during a war.
// guide/pages.ts has the words. Pictures are drawn by render.ts, so they match the map and the tray.
import { PAGES } from './guide/pages.ts';
import type { Line, Page } from './guide/pages.ts';
import * as Render from './render.ts';
import type { PieceName, Picture } from './render/types.ts';

export { PAGES, WORDS } from './guide/pages.ts';

/** Puts a picture into its box. */
type Draw<Shown> = (box: Element, picture: Shown) => void;

const drawPiece: Draw<PieceName> = (box, piece) => {
  box.innerHTML = Render.icon(piece);
};
const drawCrate: Draw<Picture> = (box, contents) => box.append(Render.contents(contents));

/** A new element of the page, with a text and a class if it has them. */
function element<Tag extends keyof HTMLElementTagNameMap>(
  tag: Tag,
  text = '',
  className = '',
): HTMLElementTagNameMap[Tag] {
  const made = document.createElement(tag);
  if (text) made.textContent = text;
  if (className) made.className = className;
  return made;
}

/** One line of the page: its name, with the picture before it, and what it does. */
function row<Shown>([name, text, picture, className]: Line<Shown>, draw: Draw<Shown>): HTMLElement {
  const box = element('div', '', [picture && 'pic', className].filter(Boolean).join(' '));
  const term = element('dt', name);
  if (picture) {
    const pictureBox = element('i');
    pictureBox.setAttribute('aria-hidden', 'true');
    draw(pictureBox, picture);
    term.prepend(pictureBox);
  }
  box.append(term, element('dd', text));
  return box;
}

function rows(page: Page): HTMLElement[] {
  if (page.shows === 'pieces') return (page.lines ?? []).map((line) => row(line, drawPiece));
  return (page.lines ?? []).map((line) => row(line, drawCrate));
}

function section(page: Page): HTMLElement {
  const part = element('section');
  part.append(element('h3', page.title));
  if (page.intro) part.append(element('p', page.intro));
  if (page.lines) {
    const list = element('dl');
    list.append(...rows(page));
    part.append(list);
  }
  return part;
}

/** Fills a box with the page. */
export function fill(box: Element): void {
  box.replaceChildren(...PAGES.map(section));
}
