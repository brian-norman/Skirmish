// The main loop: every frame moves the war on, and then everything that shows it.
import { Music } from '../music.ts';
import * as Render from '../render.ts';
import { Stats } from '../stats.ts';
import { feelBigMoments } from './big-moments.ts';
import { panAtEdge } from './building.ts';
import { glide, moveByFling, moveByKeys, takeOverWithKeys, zoomByWheel } from './camera-motion.ts';
import { flyHome } from './camera.ts';
import { $ } from './elements.ts';
import { showEnd, weHaveWon } from './end-screen.ts';
import { updateCoach } from './first-war.ts';
import { updateGoal, updateHud } from './hud.ts';
import { reportEvents } from './news.ts';
import { updateLesson } from './practice.ts';
import { saveWar } from './saves.ts';
import { growGatherRing } from './selection.ts';
import { camera, cameraMotion, hand, learning, messages, session, view, viewport } from './state.ts';
import { prefs } from './storage.ts';
import { finishTip, noteSurroundings, showHint } from './tips.ts';
import { stayAwake } from './wake-lock.ts';
import { passTime } from './war-time.ts';
import { looseEnds } from './walls.ts';
import { returnToMenu } from './war.ts';

/** A frame counts for no more than so many seconds, so that a page that was asleep does not jump. */
const LONGEST_FRAME = 0.1;
/** How often to look for what is new to the player, and to save the war, in seconds. */
const LOOK_EVERY = 0.4;
const SAVE_EVERY = 5;
/** For how many seconds these are shown: where somebody tapped, a note, and a tip that nothing the player does moves on. */
const PING_LASTS = 0.7;
const NOTE_LASTS = 11;
const TIP_LASTS = 14;
/** The first of `TIPS` that goes by itself. All after it do too. */
const FIRST_TIMED_TIP = 4;

/** The mark where troops were sent goes at the latest after so many seconds, but never before they have had time to set out. */
const GOAL_LASTS = 45;
const GOAL_STAYS = 0.6;
/** And otherwise when no more than this share of them is still on the way. */
const GOAL_STRAGGLERS = 0.15;

/** The day of the war behind the menu on which another begins. */
const LAST_DEMO_DAY = 25;

const context = $('map').getContext('2d')!;
/** Whether the device asks for dark colours. */
const darkColours = matchMedia('(prefers-color-scheme: dark)');
/** When the last frame was. */
let lastFrameAt = 0;
/** When to look again for what is new to the player (`noteSurroundings`). */
let nextLookAt = 0;
/** When the war was last saved. */
let lastSaveAt = 0;

/** Tells the statistics of this frame, and how long the player spent on it. The practice map is no war. */
function countTime(seconds: number) {
  if (session.demo || learning.lesson) return;
  const isPlaying = $('paused').hidden && (session.online || (session.speed && $('rules').hidden));
  Stats.watch(session.warStats, session.state, session.mySeat, isPlaying ? seconds : 0);
}

/** Begins another war behind the menu when that one is over or gets long, but not while somebody reads the rules in front of it. */
function renewDemo() {
  const { mission, over, day } = session.state;
  if (!mission && (over !== null || day > LAST_DEMO_DAY) && $('rules').hidden) returnToMenu();
}

// ---- what the player holds and points at ---------------------------------------------------------------

/** Lets go of troops that have died. */
function forgetTheDead() {
  if (!view.sel.size) return;
  const living = session.state.troops.filter((troop) => view.sel.has(troop.id));
  view.sel = new Set(living.map((troop) => troop.id));
}

/** Takes away the mark where troops were sent, once most of them are there. */
function forgetGoal() {
  const { goal } = view;
  if (!goal) return;
  const age = view.now - goal.t;
  const onTheWay = session.state.troops.filter((troop) => troop.moving && goal.ids.has(troop.id)).length;
  const isReached = age > GOAL_STAYS && onTheWay <= goal.ids.size * GOAL_STRAGGLERS;
  if (age > GOAL_LASTS || isReached) view.goal = null;
}

/** Nothing stays in hand that has run out, and nothing is shown on the map without it. */
function dropWhatRanOut() {
  if (hand.tool && !session.state.players[session.mySeat].inv[hand.tool]) hand.tool = null;
  if (!hand.tool && !hand.press) view.ghost = null;
}

/** Moves the camera, and whatever follows it. The order counts: what the player does now ends what the camera was doing by itself. */
function moveCamera(seconds: number) {
  takeOverWithKeys();
  moveByFling(seconds);
  zoomByWheel(seconds);
  panAtEdge(seconds);
  view.ends = hand.tool === 'wall' ? looseEnds() : null;
  view.touch = null;
  forgetGoal();
  moveByKeys(seconds);
  glide(seconds);
  flyHome(seconds);
}

// ---- what is told --------------------------------------------------------------------------------------

/** Says what had to wait until the look at the whole map was over. */
function tellAfterOpening() {
  const { opening } = cameraMotion;
  const waiting = messages.untilLookedOver;
  if (!waiting || (opening && !opening.from)) return;
  messages.untilLookedOver = null;
  showHint();
  waiting.forEach((tell) => tell());
}

/** The card of the first war or of the practice map. */
function updateCard() {
  if (session.state.over !== null) $('lesson').hidden = true;
  else if (learning.lesson) updateLesson();
  else if (learning.coach) updateCoach();
}

/** Looks for what is new to the player on the map, every now and then. */
function lookAround() {
  if (learning.lesson || session.endShown || view.now <= nextLookAt) return;
  nextLookAt = view.now + LOOK_EVERY;
  noteSurroundings();
}

/** Moves the line above the tray on when there was time to read it. Behind the card of the first war it waits. */
function moveHintsOn() {
  if (learning.coach && !$('lesson').hidden) {
    messages.hintSince = view.now;
    return;
  }
  const age = view.now - messages.hintSince;
  if (messages.notes.length) {
    if (age <= NOTE_LASTS) return;
    messages.notes.shift();
    showHint();
  } else if (prefs.tips >= FIRST_TIMED_TIP && age > TIP_LASTS) {
    finishTip(prefs.tips);
  }
}

/**
 * Whether the end screen is due: when we are out of the war, and again when it is over, if it has been put away since or, with others in the war,
 * has not said yet how it ended for everyone.
 */
function isEndDue() {
  if (session.online?.cut) return false;
  const isOver = session.state.over !== null;
  if (!session.endShown) return isOver || !session.state.players[session.mySeat].alive;
  const hasOthers = session.online || session.state.teams;
  return isOver && ($('end').hidden || (hasOthers && !session.endShownForAll));
}

/** Saves the war every now and then. */
function saveNowAndThen() {
  if (view.now - lastSaveAt <= SAVE_EVERY) return;
  lastSaveAt = view.now;
  saveWar();
}

/** All that belongs to a war which is played, and not only looked at behind the menu. */
function updateWarScreen(seconds: number) {
  forgetTheDead();
  moveCamera(seconds);
  tellAfterOpening();
  growGatherRing(seconds);
  updateHud();
  if (session.state.mission) updateGoal();
  updateCard();
  dropWhatRanOut();
  lookAround();
  moveHintsOn();
  if (isEndDue()) showEnd(weHaveWon());
  saveNowAndThen();
  if (session.state.ev.length) feelBigMoments();
}

// ---- the frame -----------------------------------------------------------------------------------------

/** Whether the music keeps quiet: nothing goes on, or there is something to read. */
function isMusicCalm() {
  if (session.demo) return !!session.state.mission;
  const isStill = !session.online && (!session.speed || !$('rules').hidden);
  return isStill || !$('dawn').hidden || !$('end').hidden;
}

/** Tells the music what is going on, and how much of it is on the screen. */
function playMusic(seconds: number) {
  Music.feed(session.state, view.me, {
    dt: seconds,
    cam: camera,
    W: viewport.width,
    H: viewport.height,
    speed: session.online ? 1 : session.speed,
    calm: isMusicCalm(),
  });
}

/** Draws the war as the player looks at it. */
function drawWar() {
  Render.draw(context, session.state, {
    ...view,
    W: viewport.width,
    H: viewport.height,
    dpr: viewport.pixelRatio,
  });
}

/**
 * One frame: moves the war on by the time that has passed, then the camera, and shows it all. The events of the war are read by everyone who
 * wants them, and thrown away at the end.
 */
function runFrame() {
  const now = performance.now() / 1000;
  const elapsed = Math.min(LONGEST_FRAME, now - lastFrameAt);
  lastFrameAt = now;
  view.now = now;
  view.night = darkColours.matches;

  passTime(elapsed);
  countTime(elapsed);
  if (session.demo) renewDemo();
  else updateWarScreen(elapsed);
  stayAwake();
  view.pings = view.pings.filter((ping) => now - ping.t < PING_LASTS);
  if (!session.demo && !learning.lesson && session.state.ev.length) reportEvents();
  playMusic(elapsed);
  drawWar();
  session.state.ev.length = 0;
  requestAnimationFrame(runFrame);
}

/** Runs the first frame, and each asks for the next. */
export function startLoop() {
  lastFrameAt = performance.now() / 1000;
  requestAnimationFrame(runFrame);
}
