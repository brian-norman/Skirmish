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
import { saveWar } from './saves.ts';
import { cameraMotion, hand, learning, messages, session, view } from './state.ts';
import { prefs } from './storage.ts';
import { forgetMessages, showHint } from './tips.ts';
import type { SavedWar } from './types.ts';
import { toggleWarMenu, setSpeed } from './war-menu.ts';

/** How much of the war one step is. The simulation always takes the same. */
export const STEP_SECONDS = 1 / 30;

/** Shows all of a new war for a moment, before `flyHome`. Big news waits until then. */
export function openOnWholeMap() {
  showWholeMap();
  cameraMotion.opening = { till: view.now + 2.2, from: null, at: 0 };
  messages.untilLookedOver = [];
  showHint();
}

/** For a war that nobody else has to have too. */
export const randomSeed = () => Math.floor(Math.random() * 1e9);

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

/** Leaves the war, which is saved, and shows the menu with a war of computers behind it, which has been going on for a while. */
export function returnToMenu() {
  if (!session.demo) saveWar();
  if (session.online) {
    session.online = null;
    Net.close();
  }
  session.mySeat = 0;
  session.demo = true;
  view.me = null;
  session.speed = 1;
  session.state = Sim.create({
    players: 4,
    seed: randomSeed(),
    human: false,
    colors: playerColours(prefs.color, 4),
  });
  for (let i = 0; i < 30 * 40; i++) {
    Sim.step(session.state, STEP_SECONDS);
    AI.step(session.state, STEP_SECONDS, 'hard');
    session.state.ev.length = 0;
  }
  clearWarScreen();
  $('hud').hidden = $('dawn').hidden = $('end').hidden = true;
  $('friends').hidden = $('campaign').hidden = true;
  $('menu').hidden = false;
  setPageColour(prefs.color);
  showHome();
}

/** Puts this war on the screen, and plays it. */
export function beginWar(state: SavedState, lv: Level, sp = 1) {
  session.state = Sim.fit(state);
  session.state.ev = [];
  $('news').replaceChildren();
  session.level = lv;
  session.demo = false;
  session.warStats = null;
  if (!session.online) session.mySeat = 0;
  view.me = session.mySeat;
  clearWarScreen();
  view.names = session.online?.names || null;
  if (session.state.coach) learning.coach = { way: 0, on: null };
  setPageColour(session.state.players[session.mySeat].color);
  setSpeed(sp);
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
export const resumeWar = (o: SavedWar) => {
  beginWar(o.s, o.level);
  session.warStats = o.war || null;
};

/**
 * Tells the statistics of a new war. Saved at once, so a war resumed after a crash is still the same one. id: for an online war, the name
 * everyone in it shares.
 */
export function countWar(mode: War['mode'], people = 1, id?: string | null) {
  session.warStats = Stats.start({
    mode,
    people,
    rivals: session.state.players.length - 1,
    level: people < session.state.players.length && !session.state.mission ? session.level : null,
    mission: session.state.mission?.id ?? null,
    ...(id && { war: id }),
  });
  saveWar();
}

/**
 * Says who the rivals are, when they are few enough to remember. Worked out now: by the time it is said, somebody may have taken a seat back.
 */
export function introduceRivals() {
  AI.meet(session.state);
  const all = session.state.players.filter((p) => temperOf(p.id));
  const say = all.map((p) => `${nameOf(p.id)} is ${temperOf(p.id)!.is}`).join('. ');
  if (all.length && all.length < 4) afterOpening(() => showNews(say));
}
