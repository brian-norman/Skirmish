// Playing the turns that came in, at an even pace and a little behind the clock, so that a late one is not seen.
import type { HeardCommand, Level, Seat } from '../protocol.ts';
import type { State } from '../sim/types.ts';
import { milliseconds, seconds } from './clock.ts';
import { CHOOSE, STEP, STEPS_PER_SECOND, STEPS_PER_TURN } from './limits.ts';
import { parts } from './parts.ts';
import { session } from './session.ts';
import type { OnlineWar } from './types.ts';
import { PLENTY_IN_HAND, SOONEST_EASE } from './war.ts';

/** With more turns in hand than this we run through them as fast as this phone can while still drawing. */
const RUSH_FROM = 25;
/** With more than this, the picture may wait longer, and what happens in them is old news. */
const FAR_BEHIND = 100;
/** How long to run through them before the next picture, in ms. */
const RUSH_TIME = 12;
const LONG_RUSH_TIME = 30;

/** The fewest and the most turns to stay behind the clock. */
const LEAST_MARGIN = 1;
const MOST_MARGIN = 5;
/** For how many seconds there must be a turn to spare before we stay less far behind, at most. */
const LATEST_EASE = 60;

/** Every so many turns players compare fingerprints. */
const TURNS_BETWEEN_MARKS = 40;

/** How fast to play, once so many turns more than the margin are in hand. The first that fits counts. */
const PACES = [
  { spare: 8, pace: 2 },
  { spare: 3, pace: 1.4 },
  { spare: 1, pace: 1.08 },
];
/** How fast to play with more than a turn too few in hand. */
const SLOWED = 0.92;

/** How fast to play with so many turns in hand, 1 for as fast as the clock. */
export function paceFor(inHand: number, margin: number): number {
  const faster = PACES.find(({ spare }) => inHand > margin + spare);
  if (faster) return faster.pace;
  return inHand < margin - 1 ? SLOWED : 1;
}

/**
 * Called for every frame, with the seconds since the last one. Plays received turns. `afterStep` is called after every step, and may leave the war.
 * Returns how far the picture is from the step before the last one to the last: a share.
 */
export function drive(war: OnlineWar, s: State, elapsed: number, afterStep: () => void): number {
  war.s = s;
  if (war.back) return 1;
  const inHand = war.recv - war.at;
  if (!war.running) {
    if (inHand < war.margin) return standStill(war, elapsed);
    war.running = true;
  }
  if (inHand < 1 && !war.stepsDone) {
    stayFurtherBehind(war);
    return standStill(war, elapsed);
  }
  easeMargin(war);

  const isRushing = inHand > RUSH_FROM;
  const rushUntil = milliseconds() + (inHand > FAR_BEHIND ? LONG_RUSH_TIME : RUSH_TIME);
  const isStepDue = () =>
    isRushing ? war.recv - war.at > war.margin && milliseconds() < rushUntil : war.unplayed >= STEP;
  war.unplayed += elapsed * paceFor(inHand, war.margin);
  while (isStepDue()) {
    if (war.stepsDone === 0) {
      if (war.at >= war.recv) {
        war.unplayed = STEP;
        break;
      }
      beginTurn(war, s);
    }
    war.stepsDone = (war.stepsDone + 1) % STEPS_PER_TURN;
    war.unplayed = isRushing ? 0 : war.unplayed - STEP;
    stepWar(s, STEP, war.settings.level);
    afterStep();
    if (session.war !== war) return 1;
    if (inHand > FAR_BEHIND) s.ev.length = 0;
  }
  return Math.min(1, war.unplayed * STEPS_PER_SECOND);
}

/** Finishes the last step, and stands still there. Returns the same as `drive`. */
function standStill(war: OnlineWar, elapsed: number): number {
  war.unplayed = Math.min(STEP, war.unplayed + elapsed);
  return war.unplayed * STEPS_PER_SECOND;
}

/** We ran dry: keep a little more in hand from now on, and take longer to believe that less would do. */
function stayFurtherBehind(war: OnlineWar): void {
  war.running = false;
  war.margin = Math.min(MOST_MARGIN, war.margin + 1);
  war.marginCheckedAt = seconds();
  war.fewestInHand = PLENTY_IN_HAND;
  war.secondsToEase = Math.min(LATEST_EASE, war.secondsToEase * 2);
}

/** If there was always one to spare for a while, an order may as well take less long. */
function easeMargin(war: OnlineWar): void {
  const now = seconds();
  if (now - war.marginCheckedAt <= war.secondsToEase) return;
  if (war.fewestInHand > 1) war.margin = Math.max(LEAST_MARGIN, war.margin - 1);
  war.marginCheckedAt = now;
  war.fewestInHand = PLENTY_IN_HAND;
  war.secondsToEase = Math.max(SOONEST_EASE, war.secondsToEase / 2);
}

/** Before the first step of the next turn: takes a fingerprint now and then, and plays the commands of that turn. */
function beginTurn(war: OnlineWar, s: State): void {
  war.fewestInHand = Math.min(war.fewestInHand, war.recv - war.at);
  if (war.at > 0 && war.at % TURNS_BETWEEN_MARKS === 0) war.mark = [war.at, parts.Sim.mark(s)];
  war.at++;
  for (const [turn, seat, command] of war.log) {
    if (turn === war.at) playCommand(s, seat, command);
  }
}

/**
 * Plays one command of a turn. `Sim.apply` takes anything, but for a takeover it is here that the seat is looked up.
 * Trusted: that the seat is a number. In a copy from another player it can be any text, and `isCopyOf` does not look.
 */
function playCommand(s: State, seat: Seat, command: HeardCommand | undefined): void {
  const kind = command?.[0];
  if (kind !== 'ai' && kind !== 'me') {
    parts.Sim.apply(s, seat, command);
    return;
  }
  const player = s.players[seat];
  if (player) player.ai = kind === 'ai';
}

/** One step of the war. The world holds still each morning until every person has chosen, or time runs out. */
export function stepWar(s: State, elapsed: number, level: Level): void {
  const choosing = s.players.filter((player) => !player.ai && player.alive && player.offer);
  if (choosing.length > 0 && s.over === null) {
    s.hold = (s.hold || 0) + elapsed;
    parts.AI.step(s, 0, level);
    if (s.hold < CHOOSE) return;
    for (const player of choosing) parts.Sim.choose(s, player.id, 0);
  }
  s.hold = 0;
  parts.Sim.step(s, elapsed);
  parts.AI.step(s, elapsed, level);
}
