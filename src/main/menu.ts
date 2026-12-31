// The menu, which is the first thing on the screen, and its second page, where a single war is set up.
import type { Level } from '../protocol.ts';
import { showDemoBesideMenu } from './camera.ts';
import { playerColours, setPageColour } from './colours.ts';
import { $ } from './elements.ts';
import { menuChoices, singleWarNote, warLength } from './menu-choices.ts';
import type { Choice, Progress } from './menu-choices.ts';
import { LEVEL_CHOICES, fillChoices, fillColourChoices, numberChoices, textElement } from './page-parts.ts';
import { roomToRejoin, lessonToResume, roomToReopen, missionToResume, missionsWon } from './saves.ts';
import { session } from './state.ts';
import { FIRST_WAR_KEY, PREFS_KEY, SINGLE_WAR_KEY, prefs, store } from './storage.ts';

/** With the player there are then as many as there are colours. */
const MOST_RIVALS = 7;
/** How a button looks, by its place in the menu. */
const CLASS_OF: Record<Choice['place'], string> = { lead: 'go', choice: 'pill', link: '', absent: '' };

/** What the player has left behind, and how far they have come. */
function progressSoFar(): Progress {
  const lodge = roomToReopen();
  return {
    lodge,
    ticket: lodge ? null : roomToRejoin(), // one room is enough
    singleWar: store.get(SINGLE_WAR_KEY),
    firstWar: store.get(FIRST_WAR_KEY),
    lesson: lessonToResume(),
    won: missionsWon(),
    mission: missionToResume(),
    learnt: prefs.learnt,
    wars: prefs.wars,
  };
}

/**
 * The menu leads with one thing: whatever was left behind, else the first war, else the campaign. The rest is smaller, and what a war needs to
 * know is asked only once you want one.
 */
export function showHome() {
  const progress = progressSoFar();
  const choices = menuChoices(progress);
  // Looked up first: moving one group takes the other off the page for a moment.
  const buttons = new Map(choices.map(({ id }) => [id, $(id)]));
  const relearn = $('relearn');
  const guideButton = $('guideBtn');
  for (const choice of choices) showChoice(buttons.get(choice.id)!, choice);
  relearn.hidden = !progress.lesson;

  // Moved, not only restyled, so the keyboard meets them in the same order.
  const buttonsAt = (...places: Choice['place'][]) =>
    choices.filter(({ place }) => places.includes(place)).map(({ id }) => buttons.get(id)!);
  $('choices').replaceChildren(...buttonsAt('lead'), ...buttonsAt('choice'));
  $('links').replaceChildren(...buttonsAt('link', 'absent'), relearn, guideButton);
  $('setupSay').textContent = singleWarNote(progress.singleWar);
  toggleSetup(false);
}

/** Has a button of the menu say what it is for, as large as its place asks. */
function showChoice(button: HTMLButtonElement, { name, more, place }: Choice) {
  button.hidden = place === 'absent';
  button.className = CLASS_OF[place];
  if (place === 'absent') return;
  button.replaceChildren(textElement('b', name), ...(place === 'lead' ? [textElement('small', more)] : []));
}

/** Shows the page where a single war is set up, or goes back to the first. */
function toggleSetup(on: boolean) {
  $('home').hidden = on;
  $('setup').hidden = !on;
  $('menu').scrollTop = 0;
  showDemoBesideMenu();
}

/** Shows the settings of a single war, after something else than the player has changed them. */
export const showWarChoices = () => {
  for (const setting of ['rivals', 'level'] as const) showSetting(setting);
  showWarLength();
};

/** Has the form of the menu say what a setting is. */
const showSetting = (setting: 'color' | 'rivals' | 'level') => {
  $('menu').elements[setting].value = String(prefs[setting]);
};

const showWarLength = () => {
  $('howLong').textContent = warLength(prefs.rivals);
};

/** Takes over what the player has chosen in the menu. The war behind it wears their colour too. */
function takeSettings() {
  const { color, rivals, level } = $('menu').elements;
  prefs.color = +color.value;
  prefs.rivals = +rivals.value;
  prefs.level = level.value as Level; // LEVEL_CHOICES has no others
  store.set(PREFS_KEY, prefs);
  setPageColour(prefs.color);
  showWarLength();
  if (!session.demo) return;
  const { players } = session.state;
  for (const [i, colour] of playerColours(prefs.color, players.length).entries()) players[i].color = colour;
}

/** Fills in what there is to choose, and connects the menu, all but the buttons that begin a war (single-war.ts and others). */
export function wireMenu() {
  fillColourChoices('inks', 'color', 'c');
  fillChoices('rivals', 'rivals', numberChoices(1, MOST_RIVALS));
  fillChoices('levels', 'level', LEVEL_CHOICES);
  for (const setting of ['color', 'rivals', 'level'] as const) showSetting(setting);
  showWarLength();
  $('menu').onchange = takeSettings;
  $('soloBtn').onclick = () => {
    toggleSetup(true);
    $('play').focus({ preventScroll: true });
  };
  $('setupBack').onclick = () => {
    toggleSetup(false);
    $('soloBtn').focus({ preventScroll: true });
  };
}
