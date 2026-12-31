// The room before a war, as the page shows it: its code, who is in, and what the host has chosen. lobby.ts has the ways in and out.
import type { LobbyView } from '../net.ts';
import { Net } from '../net.ts';
import { LINES } from '../render.ts';
import type { TeamId } from '../sim/types.ts';
import { setPageColour } from './colours.ts';
import { $ } from './elements.ts';
import {
  canHaveComputers,
  coloursOfOthers,
  computerRivals,
  lineForGuest,
  lineForHost,
  ownColour,
  personRows,
  sideBox,
} from './lobby-rows.ts';
import type { PersonRow } from './lobby-rows.ts';
import { textElement } from './page-parts.ts';

/** With more people than this, the list has two columns. */
const ONE_COLUMN = 4;
/** The two boxes when there are teams. */
export const SIDES = [0, 1] as const satisfies TeamId[];

/** Shows the room: its code, who is in, and what is going to be played. isCopied: the button still says so. */
export function showRoom(lobbyView: LobbyView, isCopied: boolean) {
  $('frShown').textContent = Net.code;
  if (!isCopied) $('frCopy').textContent = 'Copy link';
  $('frOpts').hidden = $('frStart').hidden = !Net.host;
  const isFair = Net.fair(lobbyView);
  $('frStart').disabled = !isFair;
  $('frSay').textContent = Net.host
    ? lineForHost(lobbyView, { isFair, isRematch: Net.again })
    : lineForGuest(lobbyView, Net.hostAway);
  showSeats(lobbyView);
  showColours(lobbyView);
  showOptions(lobbyView);
}

/** Who is in: one list, or a box for each of two teams. */
function showSeats(lobbyView: LobbyView) {
  const { seats, bots } = lobbyView;
  const teams = Net.teams(lobbyView);
  $('frSides').hidden = !teams;
  $('frSeats').hidden = !!teams;
  $('frSeats').classList.toggle('many', seats.length > ONE_COLUMN);
  if (!teams) {
    $('frSeats').replaceChildren(...listItems(personRows(seats, Net.me), computerRivals(bots)));
    return;
  }
  for (const side of SIDES) showSide(lobbyView, teams, side);
}

/** One of the two teams. `!`: index.html has these three in both boxes. */
function showSide(lobbyView: LobbyView, teams: TeamId[], side: (typeof SIDES)[number]) {
  const { title, isOurs, isJoinable, people, computers } = sideBox(lobbyView, teams, side, Net.me);
  const box = $(`frSide${side}`);
  box.classList.toggle('on', isOurs);
  box.querySelector('b')!.textContent = title;
  box.querySelector('ul')!.replaceChildren(...listItems(people, computers));
  box.querySelector('button')!.hidden = !isJoinable;
}

/** People as items of a list, and a line about the computers below them, if there is one. */
const listItems = (people: PersonRow[], computers: string): HTMLLIElement[] => [
  ...people.map(personItem),
  ...(computers ? [textElement('li', computers)] : []),
];

function personItem({ colour, name }: PersonRow): HTMLLIElement {
  const dot = document.createElement('i');
  dot.style.setProperty('--c', LINES[colour].c);
  const item = document.createElement('li');
  item.append(dot, textElement('span', name));
  return item;
}

/** The page wears the colour we have in this room, and those of others cannot be chosen. */
function showColours(lobbyView: LobbyView) {
  const own = ownColour(lobbyView, Net.me);
  if (own !== undefined) {
    setPageColour(own);
    $(`frC${own}`).checked = true;
  }
  const taken = coloursOfOthers(lobbyView, Net.me);
  for (const choice of $('frInks').children) choice.disabled = taken.includes(+choice.value);
}

/** What the host has chosen, and what there is to choose. */
function showOptions(lobbyView: LobbyView) {
  const { bots, level, mode } = lobbyView;
  for (const choice of $('frBots').querySelectorAll('input')) {
    choice.checked = +choice.value === bots;
    choice.disabled = !canHaveComputers(lobbyView, +choice.value, Net.SEATS);
  }
  if (mode === 'coop') $('frBot-0').disabled = true; // they are who we fight
  for (const choice of $('frLevels').querySelectorAll('input')) choice.checked = choice.value === level;
  for (const choice of $('frModes').querySelectorAll('input')) choice.checked = choice.value === mode;
}
