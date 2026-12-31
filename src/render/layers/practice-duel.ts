// The slow duel of the practice map.
import type { Seen } from '../../seen.ts';
import type { ShowDuel } from '../../sim/types.ts';
import * as Lesson from '../../tutorial.ts';
import { TAU } from '../maths.ts';
import { LINES } from '../palette.ts';
import { drawDie, traceDie } from '../pieces/dice.ts';
import type { Stage } from '../stage.ts';
import type { PlayerColour } from '../types.ts';

// Everything here is in pixels of the screen.
/** How far each of the two stands from the middle, and how much further off they begin. */
const APART = 58;
const COMES_FROM = 44;
/** How far below the middle they stand, and how far above it their dice are. */
const TROOP_BELOW = 34;
const DICE_ABOVE = 30;
/** Between the middles of two dice of one side. */
const DICE_APART = 50;
/** How high the winner hops. */
const HOP = 12;

/** How many times their usual size dice have, when there is one and when there are more. */
const ONE_DIE = 3.6;
const MORE_DICE = 3;
/** How many times a second a tumbling die shows another number. */
const TUMBLES = 13;

/** One of the two: 0 is the player, 1 the rival. */
type Side = 0 | 1;
/** How far the round is that is being shown. */
interface Round {
  /** Where the middle of it is on the screen. */
  x: number;
  y: number;
  /** Seconds since the dice were thrown. Less than 0 before that. */
  sinceThrow: number;
  /** The two have met, so their dice are out. */
  haveMet: boolean;
  /** The dice lie still, and one side has won. */
  hasLanded: boolean;
  winner: Side;
}

/** The tutorial's slow fight: two troops, with dice big enough to read. */
export function drawPracticeDuel(stage: Stage) {
  const { g, view, screenX, screenY } = stage;
  const { duel } = view;
  if (!duel) return;
  const [ours, theirs] = duel.rounds[duel.n];
  const sinceThrow = duel.t - Lesson.WAIT;
  const round: Round = {
    x: screenX(duel.x) + shiftUphill(duel),
    y: screenY(duel.y),
    sinceThrow,
    haveMet: duel.t >= Lesson.MEET,
    hasLanded: sinceThrow >= Lesson.ROLL,
    winner: Math.max(...ours) > Math.max(...theirs) ? 0 : 1,
  };
  const toGo = view.calm ? 0 : Math.max(0, 1 - duel.t / Lesson.MEET) * COMES_FROM;
  drawSide(stage, round, 0, round.x + (-APART - toGo), ours);
  drawSide(stage, round, 1, round.x + (APART + toGo), theirs);
  g.globalAlpha = 1;
}

/** On a slope the two are drawn to one side, so that whoever stands higher is on the hill. */
function shiftUphill({ up: whoIsHigher, n: round }: Seen<ShowDuel>): number {
  if (!whoIsHigher) return 0;
  return whoIsHigher[round] ? -APART : APART;
}

/** One of the two with all of their dice. The winner hops, and the loser fades. */
function drawSide(stage: Stage, round: Round, side: Side, x: number, dice: readonly number[]) {
  const { g, s, view, palette } = stage;
  const seat = side ? 1 - view.me! : view.me!; // only somebody who plays practises, against one rival
  const colour = LINES[s.players[seat].color];
  const sinceLanding = round.sinceThrow - Lesson.ROLL;
  const hasWon = round.hasLanded && side === round.winner;
  const hasLost = round.hasLanded && side !== round.winner;
  const hop =
    hasWon && !view.calm ? Math.max(0, Math.sin(Math.min(1, sinceLanding * 2.5) * Math.PI)) * HOP : 0;
  g.globalAlpha = hasLost ? Math.max(0.12, 1 - sinceLanding * 1.4) : 1;
  g.fillStyle = colour.c;
  g.strokeStyle = palette.ink;
  g.lineWidth = 4;
  g.beginPath();
  g.arc(x, round.y + TROOP_BELOW - hop, 15, 0, TAU);
  g.fill();
  g.stroke();
  if (!round.haveMet) return;
  const best = Math.max(...dice);
  dice.forEach((rolled, i) => {
    const isBeaten = round.hasLanded && (hasLost || rolled !== best);
    const dieX = x + (i - (dice.length - 1) / 2) * DICE_APART;
    const isTumbling = round.sinceThrow >= 0 && !round.hasLanded && !view.calm;
    g.save();
    g.globalAlpha = isBeaten ? 0.35 : 1;
    g.translate(dieX, round.y - DICE_ABOVE - hop);
    const scale = dice.length > 1 ? MORE_DICE : ONE_DIE;
    g.scale(scale, scale);
    if (isTumbling) g.rotate(Math.sin(view.now * 22 + side * 2 + i) * 0.22);
    if (round.hasLanded) drawDie(g, 0, 0, rolled, colour.c, colour.on);
    else if (isTumbling) drawDie(g, 0, 0, tumblingNumber(view.now, side, i), colour.c, colour.on);
    else drawUnknownDie(g, colour);
    g.restore();
  });
}

/** What a die shows while it tumbles: something else all the time, and on each die. */
const tumblingNumber = (now: number, side: Side, i: number) =>
  1 + ((Math.floor(now * TUMBLES) * 5 + side * 3 + i * 2) % 6);

/** A die that nobody has thrown yet. */
function drawUnknownDie(g: CanvasRenderingContext2D, colour: PlayerColour) {
  g.fillStyle = colour.c;
  traceDie(g, 0, 0);
  g.fill();
  g.fillStyle = colour.on;
  g.font = '800 10px Overpass, system-ui, sans-serif';
  g.textAlign = 'center';
  g.textBaseline = 'middle';
  g.fillText('?', 0, 0.6);
}
