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

export const STEP_SECONDS = 1 / 30;
export function openOnWholeMap() {
  showWholeMap();
  cameraMotion.opening = { till: view.now + 2.2, from: null, at: 0 };
  messages.untilLookedOver = [];
  showHint();
}
export const randomSeed = () => Math.floor(Math.random() * 1e9);
function clearView() {
  view.trail = view.goal = view.touch = view.duel = view.names = null;
  view.marks = [];
  view.sel = new Set();
  view.pings = [];
  view.gather = view.ghost = null;
}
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
export const resumeWar = (o: SavedWar) => {
  beginWar(o.s, o.level);
  session.warStats = o.war || null;
}; // a war saved by an older version is not counted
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
} // saved at once, so a war resumed after a crash is still the same one
export function introduceRivals() {
  AI.meet(session.state);
  const all = session.state.players.filter((p) => temperOf(p.id));
  const say = all.map((p) => `${nameOf(p.id)} is ${temperOf(p.id)!.is}`).join('. ');
  if (all.length && all.length < 4) afterOpening(() => showNews(say));
} // worked out now: by the time it is said, somebody may have taken a seat back
