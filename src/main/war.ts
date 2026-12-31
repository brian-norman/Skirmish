// A war comes on the screen, and leaves it again.
import * as AI from '../ai.ts';
import { Music } from '../music.ts';
import { Net } from '../net.ts';
import type { Level } from '../protocol.ts';
import * as Render from '../render.ts';
import * as Sim from '../sim.ts';
import type { SavedState } from '../sim/types.ts';
import type { War } from '../stats.ts';
import { Stats } from '../stats.ts';
import { centreOnHome, showWholeMap, stopCamera } from './camera.ts';
import { playerColours, setPageColour } from './colours.ts';
import { $ } from './elements.ts';
import { updateHud } from './hud.ts';
import { endLearning } from './lesson-card.ts';
import { showHome } from './menu.ts';
import { afterOpening, showNews } from './news.ts';
import { nameOf, temperOf } from './players.ts';
import { saveKey, saveWar } from './saves.ts';
import { cameraMotion, hand, learning, messages, session, view } from './state.ts';
import { prefs, store } from './storage.ts';
import { forgetMessages, showHint } from './tips.ts';
import type { SavedWar } from './types.ts';
import { toggleWarMenu, setSpeed } from './war-menu.ts';

/** How much of the war one step is. The simulation always takes the same. */
export const STEP_SECONDS = 1 / 30;
/** Seeds are smaller than this. */
const SEEDS = 1e9;
/** For how long the camera stays on the whole map of a new war, in seconds. */
const LOOK_AT_MAP = 2.2;
/** For how long the war behind the menu has been going on, in steps: 40 seconds. */
const DEMO_STEPS = 30 * 40;
/** And how many computers fight it. */
const DEMO_PLAYERS = 4;
/** More rivals than this are not introduced. */
const MOST_TO_REMEMBER = 3;

/** Shows all of a new war for a moment, before `flyHome`. Big news waits until then. */
export function openOnWholeMap() {
  showWholeMap();
  cameraMotion.opening = { till: view.now + LOOK_AT_MAP, from: null, at: 0 };
  messages.untilLookedOver = [];
  showHint();
}

/** For a war that nobody else has to have too. */
export const randomSeed = () => Math.floor(Math.random() * SEEDS);

/** Nobody is picked up, nothing is in hand, and nothing is pointed at. */
function clearView() {
  view.trail = view.goal = view.touch = view.duel = view.names = null;
  view.marks = [];
  view.sel = new Set();
  view.pings = [];
  view.gather = view.ghost = null;
}

/**
 * Clears away all that belongs to the last war, before another comes on the screen. Each part of the page has a function that clears its own.
 */
function clearWarScreen() {
  $('endNote').textContent = '';
  toggleWarMenu(false);
  $('rules').hidden = true;
  $('paused').hidden = $('away').hidden = true;
  forgetMessages();
  stopCamera();
  endLearning();
  clearView();
  hand.tool = null;
  session.timeOwed = 0;
  session.endShown = session.endShownForAll = false;
  Render.clear();
}

/** A war to look at behind the menu, which has been going on for a while. */
function warOfComputers() {
  const s = Sim.create({
    players: DEMO_PLAYERS,
    seed: randomSeed(),
    human: false,
    colors: playerColours(prefs.color, DEMO_PLAYERS),
  });
  for (let i = 0; i < DEMO_STEPS; i++) {
    Sim.step(s, STEP_SECONDS);
    AI.step(s, STEP_SECONDS, 'hard');
    s.ev.length = 0;
  }
  return s;
}

/** Leaves the war, which is saved, and shows the menu with a war of computers behind it. */
export function returnToMenu() {
  if (!session.demo) {
    Stats.away(session.warStats, session.state, 'menu');
    saveWar();
  }
  if (session.online) {
    session.online = null;
    Net.close();
  }
  session.mySeat = 0;
  session.demo = true;
  view.me = null;
  session.speed = 1;
  session.state = warOfComputers();
  clearWarScreen();
  $('hud').hidden = $('dawn').hidden = $('end').hidden = true;
  $('friends').hidden = $('campaign').hidden = true;
  $('menu').hidden = false;
  setPageColour(prefs.color);
  showHome();
}

/** Puts this war on the screen, and plays it. */
export function beginWar(state: SavedState, level: Level, speed = 1) {
  session.state = Sim.fit(state);
  session.state.ev = [];
  $('news').replaceChildren();
  session.level = level;
  session.demo = false;
  session.warStats = null;
  if (!session.online) session.mySeat = 0;
  view.me = session.mySeat;
  clearWarScreen();
  view.names = session.online?.names || null;
  if (session.state.coach) learning.coach = { way: 0, on: null };
  setPageColour(session.state.players[session.mySeat].color);
  setSpeed(speed);
  document.body.toggleAttribute('data-teams', !!session.state.teams);
  $('speed').hidden = !!session.online;
  $('netNote').hidden = true;
  $('friends').hidden = $('campaign').hidden = $('menu').hidden = $('dawn').hidden = $('end').hidden = true;
  $('hud').hidden = false;
  centreOnHome();
  Music.accent('begin');
  $('goal').hidden = !session.state.mission;
  updateHud(true);
  showHint();
}

/** Goes on with a war that was saved. One saved by an older version is not counted. */
export const resumeWar = (saved: SavedWar) => {
  beginWar(saved.s, saved.level);
  session.warStats = saved.war || null;
};

/**
 * Tells the statistics of a new war, and of the unfinished one whose save it replaces, if there is one. Saved at once, so a war resumed after a
 * crash is still the same one. id: for an online war, the name everyone in it shares.
 */
export function countWar(mode: War['mode'], people = 1, id?: string | null) {
  const replaced = session.online ? null : store.get(saveKey());
  if (replaced) Stats.away(replaced.war, replaced.s, 'new');
  const { players, mission } = session.state;
  // It says how well the computers play, if there are any and that was chosen.
  const hasLevel = people < players.length && !mission;
  session.warStats = Stats.start({
    mode,
    people,
    rivals: players.length - 1,
    level: hasLevel ? session.level : null,
    mission: mission?.id ?? null,
    ...(id && { war: id }),
  });
  saveWar();
}

/**
 * Says who the rivals are, when they are few enough to remember. Worked out now: by the time it is said, somebody may have taken a seat back.
 */
export function introduceRivals() {
  AI.meet(session.state);
  const introductions = session.state.players.flatMap(({ id }) => {
    const temper = temperOf(id);
    return temper ? [`${nameOf(id)} is ${temper.is}`] : [];
  });
  if (!introductions.length || introductions.length > MOST_TO_REMEMBER) return;
  const say = introductions.join('. ');
  afterOpening(() => showNews(say));
}
