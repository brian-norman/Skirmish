// The campaign: one line of missions, a word from whoever asks, go.
import * as Campaign from '../campaign.ts';
import * as Render from '../render.ts';
import { LINES, icon } from '../render.ts';
import * as Sim from '../sim.ts';
import type { MissionWar } from '../sim/types.ts';
import { showDemoBesideMenu } from './camera.ts';
import { $ } from './elements.ts';
import { MOOD_OF, missionLine, missionToShow, placeInStory, startLabel } from './mission-list.ts';
import type { MissionEntry } from './mission-list.ts';
import { faceSvg, textElement } from './page-parts.ts';
import { missionToResume, missionsWon } from './saves.ts';
import { session, view } from './state.ts';
import { PREFS_KEY, prefs, store } from './storage.ts';
import type { SavedMission } from './types.ts';
import { beginWar, countWar, resumeWar, randomSeed, openOnWholeMap, returnToMenu } from './war.ts';

/** The mission being looked at: its id. Empty until the campaign is opened. */
let shownMission = '';
/** The character whose story is on the screen, if there is one. */
let shownCharacter: string | null = null;

/** Opens the campaign at this mission, or at the one that was left or comes next. */
export function showCampaign(id?: string) {
  returnToMenu();
  $('menu').hidden = true;
  $('campaign').hidden = false;
  $('campaign').scrollTop = 0;
  const won = missionsWon();
  shownMission = missionToShow(id, missionToResume(), won);
  shownCharacter = null;
  showBriefing();
}

/** The mission being looked at as it was left, or null. */
function shownMissionToResume(): SavedMission | null {
  const saved = missionToResume();
  return saved?.s.mission.id === shownMission ? saved : null;
}

// ---- the briefing --------------------------------------------------------------------

/** Shows the line of missions, and what the one being looked at is about. */
function showBriefing() {
  const won = missionsWon();
  const leftBehind = shownMissionToResume();
  const mission = Campaign.MISSIONS[Campaign.index(shownMission)];
  const win = won[mission.id];
  $('cpList').replaceChildren(...missionLine(won, prefs.color).map(missionItem));
  slideToShownMission();
  $('cpNo').textContent = placeInStory(shownMission);
  $('cpTitle').textContent = mission.name;
  $('cpQuote').textContent = mission.quote;
  $('cpWho').textContent = Campaign.CAST[mission.from].name;
  $('cpFace').innerHTML = faceSvg(mission.from, 'calm');
  const task = textElement('b', mission.task);
  if (mission.piece) task.insertAdjacentHTML('afterbegin', icon(mission.piece));
  $('cpBrief').replaceChildren(
    task,
    textElement('p', mission.how),
    ...(win ? [textElement('p', `Won on day ${win.day}`)] : []),
  );
  $('cpGo').textContent = startLabel(leftBehind, !!win);
  $('cpOver').hidden = !leftBehind;
  showCharacters();
  showMissionMap();
}

/** One mission in the line: a face, or the number of one that is still locked. */
function missionItem({ id, number, label, isOpen, isWon, face, colour }: MissionEntry): HTMLLIElement {
  const button = document.createElement('button');
  const picture = document.createElement('i');
  button.type = 'button';
  button.dataset.id = id;
  button.disabled = !isOpen;
  button.className = isWon ? 'done' : '';
  button.setAttribute('aria-pressed', String(id === shownMission));
  button.setAttribute('aria-label', label);
  button.style.setProperty('--c', LINES[colour].c);
  if (isOpen) picture.innerHTML = faceSvg(face, 'calm', true);
  else picture.textContent = String(number);
  button.append(picture);
  const item = document.createElement('li');
  item.append(button);
  return item;
}

/** On a phone the line slides: puts the mission being looked at in its middle. */
function slideToShownMission() {
  const line = $('cpList');
  const item = line.children[Campaign.index(shownMission)] as HTMLElement; // an <li> for each mission
  line.scrollLeft = item.offsetLeft - line.offsetLeft - (line.clientWidth - item.offsetWidth) / 2;
}

/**
 * Behind the briefing lies the map of that mission as you will find it: at its start, or where you left it. It stands still: `demo` with a
 * mission in the war is this.
 */
function showMissionMap() {
  const state = shownMissionToResume()?.s ?? newMission();
  session.state = Sim.fit(state);
  session.state.ev = [];
  session.timeOwed = 0;
  view.me = session.mySeat;
  view.marks = Campaign.marks(session.state as MissionWar); // both of the above are one
  Render.clear();
  showDemoBesideMenu();
}

/** The mission being looked at, at its start, for a player who has come this far. Without a seed its map is always the same. */
const newMission = () =>
  Campaign.build(shownMission, { color: prefs.color, done: missionsWon(), form: prefs.form });

// ---- the characters ------------------------------------------------------------------

/** Shows everyone met so far. Tap a face for a word about them. */
function showCharacters() {
  const met = Campaign.people(missionsWon());
  const shown = met.find((character) => character.id === shownCharacter);
  $('cpCast').replaceChildren(...met.map(characterButton));
  $('cpLore').hidden = !shown;
  if (shown) $('cpLore').replaceChildren(textElement('b', shown.name), ' ' + shown.text);
}

/** The face of a character, and where they stand. */
function characterButton({ id, name, side }: Campaign.Acquaintance): HTMLButtonElement {
  const button = document.createElement('button');
  const face = document.createElement('i');
  button.type = 'button';
  button.dataset.id = id;
  button.setAttribute('aria-pressed', String(id === shownCharacter));
  button.setAttribute('aria-label', `${name}, ${side}`);
  button.style.setProperty('--c', LINES[Campaign.hue(id, prefs.color)].c);
  face.innerHTML = faceSvg(id, MOOD_OF[side], true);
  button.append(face, textElement('span', side));
  return button;
}

// ---- playing -------------------------------------------------------------------------

/** Begins this mission from its start. */
export function beginMission(id: string) {
  prefs.wars ||= 1;
  store.set(PREFS_KEY, prefs);
  const { color, form } = prefs;
  const war = Campaign.build(id, { color, seed: randomSeed(), done: missionsWon(), form });
  beginWar(war, 'normal');
  openOnWholeMap();
  countWar('campaign');
}

/** The button that was tapped, if it was one. `as`: clicks only come from elements. */
const buttonOf = (event: Event) => (event.target as Element).closest('button');

/** Connects the list, the faces and the buttons. Both lists are made anew, so the button that was tapped has to get the focus back. */
export function wireCampaign() {
  $('campaignBtn').onclick = () => showCampaign();
  $('cpBack').onclick = returnToMenu;
  $('cpList').onclick = (event) => {
    const button = buttonOf(event);
    if (!button || button.disabled) return;
    shownMission = button.dataset.id!; // `missionItem` gives it one
    showBriefing();
    $('cpList').querySelector<HTMLElement>('[aria-pressed=true]')!.focus({ preventScroll: true });
  };
  $('cpCast').onclick = (event) => {
    const id = buttonOf(event)?.dataset.id;
    if (!id) return;
    shownCharacter = shownCharacter === id ? null : id;
    showCharacters();
    $('cpCast').querySelector<HTMLElement>(`[data-id=${id}]`)!.focus({ preventScroll: true });
    if (shownCharacter) $('cpLore').scrollIntoView({ block: 'nearest' });
  };
  $('cpGo').onclick = () => {
    const leftBehind = shownMissionToResume();
    if (leftBehind) resumeWar(leftBehind);
    else beginMission(shownMission);
  };
  $('cpOver').onclick = () => beginMission(shownMission);
}
