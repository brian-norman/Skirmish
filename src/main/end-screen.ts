// The end of a war, for us or for everyone, and what comes after it. What it says is in end-words.ts.
import * as Campaign from '../campaign.ts';
import type { Speech } from '../campaign/state.ts';
import { Music } from '../music.ts';
import { LINES } from '../render.ts';
import * as Sim from '../sim.ts';
import type { MissionWar, PlayerId } from '../sim/types.ts';
import { Stats } from '../stats.ts';
import { showCampaign, beginMission } from './campaign-screen.ts';
import { $ } from './elements.ts';
import { emptyHand } from './empty-hand.ts';
import { endWords, isPlaceWorthTelling, ordinal, placeOf, takerInWords } from './end-words.ts';
import type { EndedWar, EndWords } from './end-words.ts';
import { beginFirstWar } from './first-war.ts';
import { showFriends, returnToRoom, askForRematch } from './lobby.ts';
import { showWarChoices } from './menu.ts';
import { faceSvg, textElement } from './page-parts.ts';
import { nameOf, ourselves } from './players.ts';
import { toggleRules } from './rules-page.ts';
import { roomToRejoin, saveOnlineWar, saveKey, missionsWon } from './saves.ts';
import { beginSingleWar } from './single-war.ts';
import { learning, session } from './state.ts';
import { PREFS_KEY, CAMPAIGN_KEY, prefs, store } from './storage.ts';
import { returnToMenu } from './war.ts';

/** `prefs.learnt` after the practice map, and `prefs.tips` for somebody who needs no more of them. */
const LEARNT_ALL = 2;
const NO_MORE_TIPS = 99;

/** Whether the war is over, and ours. */
export const weHaveWon = () =>
  session.state.over !== null && Sim.ally(session.state, session.state.over, session.mySeat);

/**
 * Shows how it ended, for us or for everyone, and what can be done next. Closes the books on the war: its save, the statistics, and what the
 * player has reached.
 */
export function showEnd(victory: boolean) {
  toggleRules(false);
  $('end').dataset.net = session.online ? '1' : '';
  session.endShown = true;
  session.endShownForAll = session.state.over !== null;
  closeBooks(victory);
  Music.accent(victory ? 'win' : 'lose');
  emptyHand();
  const war: EndedWar = {
    ...ourselves(),
    victory,
    isLesson: !!learning.lesson,
    warsBefore: prefs.wars,
  };
  sayHowItEnded(war, endWords(war));
  showPlace(war);
  noteProgress(victory);
  $('watch').hidden = session.state.over !== null;
  $('dawn').hidden = true;
  $('end').hidden = false;
  $('again').focus({ preventScroll: true });
}

/** Tells the statistics, once nothing can change for us any more, and drops the save. */
function closeBooks(victory: boolean) {
  const { state, warStats } = session;
  const { kills, taken, gave } = state.players[session.mySeat];
  if (session.endShownForAll || !state.teams) {
    Stats.end(warStats, { won: victory, days: state.day + 1, kills, taken, gave: !!gave }, state);
  }
  if (session.online) saveOnlineWar();
  else store.set(saveKey(), null);
}

/** Writes the words, with the face of whoever speaks at the end of a mission. */
function sayHowItEnded(war: EndedWar, { title, text, prize, again }: EndWords) {
  $('endTitle').textContent = title;
  $('endText').textContent = text;
  $('endPrize').textContent = prize;
  $('again').textContent = again;
  const taken = takerInWords(war, text);
  if (taken) $('endText').replaceChildren(nameInColour(taken.taker), taken.rest);
  $('endFace').hidden = !war.s.mission;
  if (Campaign.isMissionWar(war.s)) $('endFace').innerHTML = faceAtTheEnd(war.s, war.victory);
}

/** What a player is called, in their colour. */
function nameInColour(player: PlayerId) {
  const name = textElement('b', nameOf(player));
  const colour = LINES[session.state.players[player].color];
  name.className = 'by';
  name.style.setProperty('--c', colour.c);
  name.style.setProperty('--o', colour.on);
  return name;
}

/** The face of whoever speaks when a mission is won, or of the foe, who is glad that it is lost. */
function faceAtTheEnd(s: MissionWar, victory: boolean) {
  const { won, foe } = Campaign.of(s);
  const [who, , mood = 'calm']: Speech = victory ? won : [foe, '', 'glad'];
  return faceSvg(who, mood, false, s.players[session.mySeat].color);
}

/** Says where we finished, among how many. */
function showPlace(war: EndedWar) {
  $('rank').hidden = !isPlaceWorthTelling(war);
  $('rank').innerHTML = `<b>${ordinal(placeOf(war))}</b> of ${war.s.players.length}`;
}

// ---- what has been reached ------------------------------------------------------------

/** Remembers what this war has taught or won, for the menu and for whatever is played next. */
function noteProgress(victory: boolean) {
  const { state } = session;
  if (learning.lesson) {
    prefs.tips = NO_MORE_TIPS;
    prefs.learnt = LEARNT_ALL;
    store.set(PREFS_KEY, prefs);
  }
  if (state.coach && victory && !prefs.wars) suggestEasyWar();
  if (Campaign.isMissionWar(state)) noteMission(state, victory);
}

/** After the first war comes one against two easy rivals, unless there have been others. */
function suggestEasyWar() {
  prefs.wars = 1;
  prefs.rivals = 2;
  prefs.level = 'easy';
  showWarChoices();
  store.set(PREFS_KEY, prefs);
}

/** How the player is doing makes the next missions harder or easier. Going back to an old mission does not count. */
function noteMission(s: MissionWar, victory: boolean) {
  const { id } = Campaign.of(s);
  const done = missionsWon();
  if (!done[id]) {
    prefs.form = Campaign.form(prefs.form, victory);
    store.set(PREFS_KEY, prefs);
  }
  if (!victory) return;
  done[id] = { day: s.day + 1 };
  store.set(CAMPAIGN_KEY, done);
}

// ---- its buttons -----------------------------------------------------------------------

/** Goes on with whatever comes after this war, as the first button says. */
function goOn() {
  const { state, online } = session;
  if (state.mission) goOnWithCampaign(state.mission.id);
  else if (state.coach && !weHaveWon()) beginFirstWar(true);
  else if (online?.cut) returnToRoom(roomToRejoin());
  else if (online && state.over !== null) askForRematch();
  else if (online || $('end').dataset.net) showFriends();
  else beginSingleWar();
}

/** The same mission again, until it is won. After the last one the campaign opens where it is. */
function goOnWithCampaign(id: string) {
  if (weHaveWon()) showCampaign(Campaign.next(id)?.id || id);
  else beginMission(id);
}

/** Connects its buttons. The first does what it says, which `showEnd` has chosen. */
export function wireEndScreen() {
  $('again').onclick = goOn;
  $('toMenu').onclick = returnToMenu;
  $('watch').onclick = () => {
    $('end').hidden = true;
  };
}
