// Pieces of HTML that several screens are made of.
import * as Campaign from '../campaign.ts';
import type { CharacterId, Mood } from '../campaign/state.ts';
import * as Faces from '../faces.ts';
import { LINES } from '../render.ts';
import { $ } from './elements.ts';
import { prefs } from './storage.ts';

// Rows of choices, asked in the menu and again in a room: colours, and names or numbers along a line
export const inks = (id: 'inks' | 'frInks', name: string, tag: string) =>
  ($(id).innerHTML = LINES.map(
    (l, i) =>
      `<input type="radio" name="${name}" id="${tag}${i}" value="${i}" style="--c:${l.c};--t:${l.on}" aria-label="${l.name}">`,
  ).join(''));
export type Stop = [value: string | number, label: string | number];
export const stops = (
  id: 'rivals' | 'levels' | 'frBots' | 'frLevels' | 'frModes',
  name: string,
  list: Stop[],
) =>
  ($(id).innerHTML = list
    .map(([v, t]) => `<label><input type="radio" name="${name}" id="${name}-${v}" value="${v}">${t}</label>`)
    .join(''));
export const HOW: Stop[] = [
  ['easy', 'Easy'],
  ['normal', 'Normal'],
  ['hard', 'Hard'],
];
export const face = (who: CharacterId, mood: Mood | null, near?: boolean, mine = prefs.color) =>
  Faces.svg(who, LINES[Campaign.hue(who, mine)].c, mood!, near); // null is drawn like calm
export const tag = <Tag extends keyof HTMLElementTagNameMap>(
  name: Tag,
  text: string,
): HTMLElementTagNameMap[Tag] => Object.assign(document.createElement(name), { textContent: text });
