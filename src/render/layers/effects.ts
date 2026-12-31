// What fades on the map: dice, explosions, rings and bits that fly off. effect-list.ts keeps them.
import { RULES } from '../../sim.ts';
import type { DuelSide } from '../../sim/types.ts';
import { effects } from '../effect-list.ts';
import { TAU } from '../maths.ts';
import { GOLD, LINES } from '../palette.ts';
import { CRATE_NAMES } from '../pieces/crates.ts';
import { drawDie, traceDie } from '../pieces/dice.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';
import type { Effect, PlayerColour } from '../types.ts';

/** How far the small effects reach, in map units. They are left out when that is off the screen. */
const SMALL_REACH = 50;

/** Dice are too small to read below this zoom, and more pairs than this in a frame are too many. */
const DICE_FROM_ZOOM = 0.6;
const MOST_DICE = 26;
/** How high above the clash they are, how far from its middle, and how much higher they hop at first, in map units. */
const DICE_ABOVE = 25;
const DICE_APART = 8;
const DICE_HOP = 4;
/** They fade in this last share of their time. */
const DICE_FADE = 0.3;
/** Extra dice that are shown behind the best one. */
const MOST_EXTRA_DICE = 2;
/** How much bigger the winning die gets as it jumps, and how much of the losing one is left as it dims. */
const WINNER_GROWS = 0.3;
const LOSER_DIMS = 0.55;

/** The radius of the rings of the great events when they begin, and how much they grow. */
const GREAT_RING = 30;
const OUT_GROWS = 760;
const BASE_TAKEN_GROWS = 260;

/** The effect of one kind of event. */
type EffectOf<Kind extends Effect['k']> = Extract<Effect, { k: Kind }>;
type Place = { readonly x: number; readonly y: number };

/** Every effect that is not over yet. Takes those that are over off the list. */
export function drawEffects(stage: Stage) {
  const { g, view, isOnScreen } = stage;
  let diceDrawn = 0;
  for (let i = effects.length - 1; i >= 0; i--) {
    const effect = effects[i];
    const share = (view.now - effect.since) / effect.lasts;
    if (share >= 1 || share < 0) {
      effects.splice(i, 1);
      continue;
    }
    if (isSmall(effect) && !isOnScreen(effect.x, effect.y, SMALL_REACH)) continue;
    if (effect.k === 'duel') {
      if (view.cam.z < DICE_FROM_ZOOM) continue;
      diceDrawn++;
      if (diceDrawn > MOST_DICE) continue;
    }
    drawEffect(stage, effect, share);
    g.globalAlpha = 1;
  }
}

/** Is it one of those that there are many of, and that stay near their place? */
const isSmall = ({ k: kind }: Effect) =>
  kind === 'duel' || kind === 'die' || kind === 'hit' || kind === 'turn';

/** One effect. `share`: how much of its time is over, from 0 to 1, here and in all that follow. They may leave any `globalAlpha` behind. */
function drawEffect(stage: Stage, effect: Effect, share: number) {
  const { g, palette, colourOf } = stage;
  const left = 1 - share;
  switch (effect.k) {
    case 'duel':
      drawDuel(stage, effect, share);
      break;
    case 'die':
      drawRing(g, effect, 6 + share * 11, colourOf(effect.o), 3 * left + 0.5, left);
      break;
    case 'hit':
      drawRing(g, effect, 9, palette.ink, 2, 0.5 * left);
      break;
    case 'bit':
      drawBit(stage, effect, share);
      break;
    case 'turn':
      drawRing(g, effect, 26 - 18 * share, colourOf(effect.o), 3, left);
      break;
    case 'boom':
      drawExplosion(stage, effect, share);
      break;
    case 'open':
      drawOpenedCrate(stage, effect, share);
      break;
    case 'out':
      drawFallOfPlayer(stage, effect, share);
      break;
    case 'stand':
      drawRing(
        g,
        effect,
        GREAT_RING + slowingDown(share) * (RULES.stand.aura - GREAT_RING),
        colourOf(effect.o),
        16 * left,
        left,
      );
      break;
    case 'take':
      if (effect.b === 'base') drawBaseTaken(stage, effect, share);
      else drawRing(g, effect, 20 + share * 120, colourOf(effect.o), 6 * left, left * 0.8);
      break;
    case 'break':
    case 'build':
      drawRing(g, effect, 20 + share * 34, colourOf(effect.o), 6 * left, left * 0.8);
      break;
  }
}

/** How far something has got that starts fast and comes to rest. */
const slowingDown = (share: number) => 1 - (1 - share) ** 2;

// ---- rings and discs -------------------------------------------------------------

/** A ring round this place. */
function drawRing(
  g: CanvasRenderingContext2D,
  { x, y }: Place,
  radius: number,
  colour: string,
  lineWidth: number,
  alpha: number,
) {
  g.globalAlpha = alpha;
  g.strokeStyle = colour;
  g.lineWidth = lineWidth;
  g.beginPath();
  g.arc(x, y, radius, 0, TAU);
  g.stroke();
}

/** A disc round this place. Its circle stays the current path. */
function drawDisc(
  g: CanvasRenderingContext2D,
  { x, y }: Place,
  radius: number,
  colour: string,
  alpha: number,
) {
  g.globalAlpha = alpha;
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, radius, 0, TAU);
  g.fill();
}

/** A bit that flies off, slows down and shrinks. */
function drawBit({ g, colourOf }: Stage, bit: EffectOf<'bit'>, share: number) {
  const flown = 1 - (1 - share) * (1 - share);
  g.globalAlpha = 1 - share;
  g.fillStyle = colourOf(bit.o);
  g.beginPath();
  g.arc(bit.x + bit.vx * flown * 0.7, bit.y + bit.vy * flown * 0.7, bit.radius * (1 - share * 0.6), 0, TAU);
  g.fill();
}

/** An airstrike that lands: a disc, and a ring of ink that runs ahead of it. */
function drawExplosion({ g, palette, colourOf }: Stage, boom: EffectOf<'boom'>, share: number) {
  const blast = RULES.strike.r;
  const left = 1 - share;
  const spread = 1 - left ** 3;
  drawDisc(g, boom, blast * (0.4 + 0.75 * spread), colourOf(boom.o), left * 0.75);
  drawRing(g, boom, blast * (0.5 + 1.3 * spread), palette.ink, 12 * left, left);
}

/** Somebody is out: a wide disc in the colour of whoever took their last base, with a thick edge. */
function drawFallOfPlayer({ g, colourOf }: Stage, out: EffectOf<'out'>, share: number) {
  const left = 1 - share;
  const radius = GREAT_RING + slowingDown(share) * OUT_GROWS;
  g.globalAlpha = left * 0.16;
  g.beginPath();
  g.arc(out.x, out.y, radius, 0, TAU);
  g.fillStyle = colourOf(out.o);
  g.fill();
  g.globalAlpha = left * 0.9;
  g.beginPath();
  g.arc(out.x, out.y, radius, 0, TAU);
  g.strokeStyle = colourOf(out.o);
  g.lineWidth = 26 * left;
  g.stroke();
}

/** A base has a new owner: a disc in their colour with an edge. */
function drawBaseTaken({ g, colourOf }: Stage, take: EffectOf<'take'>, share: number) {
  const left = 1 - share;
  drawDisc(g, take, GREAT_RING + slowingDown(share) * BASE_TAKEN_GROWS, colourOf(take.o), left * 0.3);
  g.globalAlpha = left;
  g.strokeStyle = colourOf(take.o);
  g.lineWidth = 14 * left;
  g.stroke();
}

// ---- crates ------------------------------------------------------------------------

/** A crate is open: a ring, and what was in it in words that rise. */
function drawOpenedCrate({ g, s, view, colourOf }: Stage, open: EffectOf<'open'>, share: number) {
  drawRing(g, open, 20 + share * 200, colourOf(open.o), 10 * (1 - share), Math.max(0, 1 - share * 2.2));
  g.globalAlpha = share > 0.75 ? (1 - share) * 4 : 1;
  const colour = LINES[s.players[open.o].color];
  const risen = view.calm ? 0 : 26 * slowingDown(share);
  const scale = 1 / Math.min(1, view.cam.z); // never smaller on the screen than the words of the page
  g.save();
  g.translate(open.x, open.y - 24 - risen);
  g.scale(scale, scale);
  drawLabel(g, CRATE_NAMES[open.kind], 0, 0, colour.c, colour.on, 0);
  g.restore();
}

// ---- dice --------------------------------------------------------------------------

/**
 * The dice of a duel: the best of each side, with the extra ones stacked behind it. The winning die jumps, the losing one dims, and one that wins a
 * tie for two reasons has a golden edge.
 */
function drawDuel(stage: Stage, duel: EffectOf<'duel'>, share: number) {
  const { g, s, view } = stage;
  g.globalAlpha = share > 1 - DICE_FADE ? (1 - share) / DICE_FADE : 1;
  const hop = view.calm ? 0 : Math.sin(Math.min(1, share * 2.4) * Math.PI) * DICE_HOP;
  const y = duel.y - DICE_ABOVE - hop;
  const colourOfA = LINES[s.players[duel.a[0]].color];
  const colourOfB = LINES[s.players[duel.b[0]].color];
  drawExtraDice(stage, duel.x, y, -1, duel.a, colourOfA);
  drawExtraDice(stage, duel.x, y, 1, duel.b, colourOfB);
  const alpha = g.globalAlpha;
  const jump = view.calm ? 0 : Math.max(0, Math.sin(Math.min(1, share * 2.2) * Math.PI)) * WINNER_GROWS;
  const isTie = duel.w < 0;
  const isWonByA = duel.w === 0;
  const isWonByB = duel.w === 1;
  g.globalAlpha = isTie || isWonByA ? alpha : alpha * LOSER_DIMS;
  drawBestDie(
    stage,
    duel.x - DICE_APART,
    y,
    duel.a,
    colourOfA,
    isWonByA ? 1 + jump : 1,
    isWonByA && duel.trump,
  );
  g.globalAlpha = isTie || isWonByB ? alpha : alpha * LOSER_DIMS;
  drawBestDie(
    stage,
    duel.x + DICE_APART,
    y,
    duel.b,
    colourOfB,
    isWonByB ? 1 + jump : 1,
    isWonByB && duel.trump,
  );
  g.globalAlpha = alpha;
}

/** The extra dice of one side, stacked behind its best. `side`: -1 for the left, 1 for the right. */
function drawExtraDice(
  { g, palette }: Stage,
  x: number,
  y: number,
  side: -1 | 1,
  [, , extra]: Readonly<DuelSide>,
  colour: PlayerColour,
) {
  for (let i = Math.min(MOST_EXTRA_DICE, extra); i > 0; i--) {
    g.fillStyle = colour.c;
    g.strokeStyle = palette.land;
    g.lineWidth = 1.5;
    traceDie(g, x + side * (DICE_APART + i * 4), y - i * 5);
    g.fill();
    g.stroke();
  }
}

/** The best die of one side, this many times its usual size. */
function drawBestDie(
  { g, palette }: Stage,
  x: number,
  y: number,
  [, best]: Readonly<DuelSide>,
  colour: PlayerColour,
  scale: number,
  isGolden: boolean,
) {
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  if (isGolden) {
    g.fillStyle = GOLD;
    g.strokeStyle = palette.ink;
    g.lineWidth = 1.5;
    g.beginPath();
    g.roundRect(-10.5, -10.5, 21, 21, 6);
    g.fill();
    g.stroke();
  }
  drawDie(g, 0, 0, best, colour.c, colour.on);
  g.restore();
}
