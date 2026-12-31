// Pieces of HTML that several screens are made of.
import * as Campaign from '../campaign.ts';
import type { CharacterId, Mood } from '../campaign/state.ts';
import * as Faces from '../faces.ts';
import { LINES } from '../render.ts';
import { $ } from './elements.ts';
import { prefs } from './storage.ts';

/** Makes a row of colours to choose from, asked in the menu and again in a room. The ids of the choices are `tag` and a number. */
export const fillColourChoices = (id: 'inks' | 'frInks', name: string, tag: string) =>
  ($(id).innerHTML = LINES.map(
    (l, i) =>
      `<input type="radio" name="${name}" id="${tag}${i}" value="${i}" style="--c:${l.c};--t:${l.on}" aria-label="${l.name}">`,
  ).join(''));

/** One choice in a row: what it stands for, and what it says. */
export type RowChoice = [value: string | number, label: string | number];

/** Makes a row of names or numbers to choose from, asked in the menu and again in a room. */
export const fillChoices = (
  id: 'rivals' | 'levels' | 'frBots' | 'frLevels' | 'frModes',
  name: string,
  list: RowChoice[],
) =>
  ($(id).innerHTML = list
    .map(([v, t]) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}">${t}</label>`)
    .join(''));

/** How well the computer plays. */
export const LEVEL_CHOICES: RowChoice[] = [
  ['easy', 'Easy'],
  ['normal', 'Normal'],
  ['hard', 'Hard'],
];

/** The face of a character, as SVG. near: only the head. mine: our colour, as some of them wear it. */
export const faceSvg = (who: CharacterId, mood: Mood | null, near?: boolean, mine = prefs.color) =>
  Faces.svg(who, LINES[Campaign.hue(who, mine)].c, mood!, near); // null is drawn like calm

/** A new element with this text in it. */
export const textElement = <Tag extends keyof HTMLElementTagNameMap>(
  name: Tag,
  text: string,
): HTMLElementTagNameMap[Tag] => Object.assign(document.createElement(name), { textContent: text });
