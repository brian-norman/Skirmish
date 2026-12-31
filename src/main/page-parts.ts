// Pieces of HTML that several screens are made of.
import * as Campaign from '../campaign.ts';
import type { CharacterId, Mood } from '../campaign/state.ts';
import * as Faces from '../faces.ts';
import { LINES } from '../render.ts';
import { $ } from './elements.ts';
import { prefs } from './storage.ts';

/** Makes a row of colours to choose from, asked in the menu and again in a room. The ids of the choices are `tag` and a number. */
export function fillColourChoices(id: 'inks' | 'frInks', name: string, tag: string) {
  $(id).innerHTML = LINES.map((line, i) => {
    const field = `type="radio" name="${name}" id="${tag}${i}" value="${i}"`;
    return `<input ${field} style="--c:${line.c};--t:${line.on}" aria-label="${line.name}">`;
  }).join('');
}

/** One choice in a row: what it stands for, and what it says. */
export type RowChoice = [value: string | number, label: string | number];

/** Makes a row of names or numbers to choose from, asked in the menu and again in a room. */
export function fillChoices(
  id: 'rivals' | 'levels' | 'frBots' | 'frLevels' | 'frModes',
  name: string,
  choices: RowChoice[],
) {
  $(id).innerHTML = choices
    .map(([value, label]) => {
      const field = `type="radio" name="${name}" id="${name}-${value}" value="${value}"`;
      return `<label><input ${field}>${label}</label>`;
    })
    .join('');
}

/** The numbers from the first to the last, to choose from. */
export const numberChoices = (first: number, last: number): RowChoice[] =>
  Array.from({ length: last - first + 1 }, (_, i) => [first + i, first + i]);

/** How well the computer plays. */
export const LEVEL_CHOICES: RowChoice[] = [
  ['easy', 'Easy'],
  ['normal', 'Normal'],
  ['hard', 'Hard'],
];

/** The face of a character, as SVG. near: only the head. mine: our colour, as some of them wear it. */
export const faceSvg = (who: CharacterId, mood: Mood | null, near?: boolean, mine = prefs.color) =>
  Faces.svg(who, LINES[Campaign.hue(who, mine)].c, mood!, near); // `speak` always gives one. The Major's and the Postmaster's brows cannot be drawn without

/** A new element with this text in it. */
export const textElement = <Tag extends keyof HTMLElementTagNameMap>(
  name: Tag,
  text: string,
): HTMLElementTagNameMap[Tag] => Object.assign(document.createElement(name), { textContent: text });
