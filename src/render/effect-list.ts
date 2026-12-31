// What is fading on the map just now: how the events of the war become effects, movements and shaking. layers/effects.ts draws them.
import type { SeenEvent, SeenWar } from '../seen.ts';
import type { PlayerId } from '../sim/types.ts';
import { TAU } from './maths.ts';
import { beats, lunges, motion, rattles } from './motion.ts';
import type { Effect, Frame, LastingKind } from './types.ts';

/** How long each effect is seen, in seconds. */
const LASTS: Record<LastingKind, number> = {
  duel: 0.48,
  die: 0.4,
  hit: 0.2,
  take: 0.9,
  break: 0.5,
  build: 0.5,
  stand: 1,
  boom: 0.8,
  open: 1.6,
  turn: 0.7,
  out: 1.5,
};

/** With this many effects on the map, there is no room for another of these small ones. All others always show. */
const FULL_FOR = { duel: 260, die: 360, hit: 200, bit: 420 };

/** One pair of dice has this much ground to itself, on either side of it, */
const DICE_APART_X = 44;
const DICE_APART_Y = 40;
/** for this share of its time. */
const DICE_KEEP_PLACE = 0.8;

/** How hard the ground shakes, in pixels, and the most that all of it together can. */
const SHAKE = { out: 16, baseTaken: 12, boom: 11, myBuilding: 4, wallBroken: 2 };
const MOST_SHAKE = 18;
/** The share of that for what happens off the screen, */
const SHAKE_FROM_AFAR = 0.25;
/** which begins this many map units beyond its edge. */
const SIGHT_MARGIN = 80;

/** How many bits fly off, and how much faster than the slowest the fastest go, in map units a second. */
const BITS_OF_BASE = { count: 30, spread: 230 };
const BITS_OF_PLAYER = { count: 54, spread: 420 };
const SLOWEST_BIT = 90;

/** An event that shows on the map as it is. In `out`, the effect has a different owner. */
type ShownEvent = Extract<SeenEvent, { k: Exclude<LastingKind, 'out'> }>;
type DuelEvent = Extract<SeenEvent, { k: 'duel' }>;
type FallEvent = Extract<SeenEvent, { k: 'take' | 'out' }>;

/** What is fading on the map just now. The newest are at the end. */
export const effects: Effect[] = [];

/** Takes this frame's events in, as effects, little movements and shaking. Call it once a frame, or everything happens twice. */
export function takeInEvents(s: SeenWar, view: Frame) {
  for (const event of s.ev) {
    if (!view.calm) startMovement(event, view.now);
    addEffect(event, view.now);
    if (view.me !== null && !view.calm) shakeGround(event, view);
  }
}

/** The little movement of a troop, wall or building, if this event is about one. */
function startMovement(event: SeenEvent, now: number) {
  if (event.k === 'duel') {
    lunges.set(event.a[3], [now, event.ux, event.uy]);
    lunges.set(event.b[3], [now, -event.ux, -event.uy]);
  } else if (event.k === 'hit') {
    rattles.set(event.id, now);
  } else if (event.k === 'spawn') {
    beats.set(event.id, now);
  }
}

// ---- effects -----------------------------------------------------------------

/** What this event leaves on the map, if anything. */
function addEffect(event: SeenEvent, now: number) {
  switch (event.k) {
    case 'duel':
      addDice(event, now);
      break;
    case 'die':
    case 'hit':
      if (effects.length < FULL_FOR[event.k]) show(event, now);
      break;
    case 'stand':
      if (event.on) show(event, now);
      break;
    case 'take':
    case 'break':
    case 'build':
    case 'boom':
    case 'open':
    case 'turn':
      show(event, now);
      break;
    case 'out':
      effects.push({ ...event, o: event.by, since: now, lasts: LASTS.out });
      break;
  }
}

/** Adds an event as it is, for as long as its kind lasts. */
const show = (event: ShownEvent, now: number) =>
  effects.push({ ...event, since: now, lasts: LASTS[event.k] });

/**
 * The dice of a duel. One pair of dice to a patch of ground, or a melee vanishes under them. Of those rolled at once, golden ones are shown first.
 */
function addDice(duel: DuelEvent, now: number) {
  if (duel.trump) {
    for (let i = effects.length - 1; i >= 0; i--) {
      const effect = effects[i];
      if (effect.since === now && !effect.trump && isDiceNear(effect, duel)) effects.splice(i, 1);
    }
  }
  if (effects.length >= FULL_FOR.duel) return;
  const isPlaceTaken = effects.some(
    (effect) => isDiceNear(effect, duel) && now - effect.since < effect.lasts * DICE_KEEP_PLACE,
  );
  if (!isPlaceTaken) show(duel, now);
}

/** Is this a pair of dice, on the same patch of ground as this duel? */
const isDiceNear = (effect: Effect, duel: DuelEvent) =>
  effect.k === 'duel' &&
  Math.abs(effect.x - duel.x) < DICE_APART_X &&
  Math.abs(effect.y - duel.y) < DICE_APART_Y;

// ---- weight --------------------------------------------------------------------

/** Weight: how hard the ground shakes, less when it is somebody else's trouble off screen. Bits fly where a base falls in sight or somebody is out. */
function shakeGround(event: SeenEvent, view: Frame) {
  if (event.x === undefined || event.y === undefined) return;
  const weight = weightOf(event, event.o === view.me || event.was === view.me);
  if (!weight) return;
  const isSeen = isInSight(view, event.x, event.y);
  motion.shake = Math.min(MOST_SHAKE, Math.max(motion.shake, weight * (isSeen ? 1 : SHAKE_FROM_AFAR)));
  if (event.k === 'out' || (event.k === 'take' && event.b === 'base' && isSeen)) throwBits(event, view.now);
}

/** How hard this shakes the ground, or 0. `isMine`: the player has it now, or had it before. */
function weightOf(event: SeenEvent, isMine: boolean): number {
  if (event.k === 'out') return SHAKE.out;
  if (event.k === 'boom') return SHAKE.boom;
  if (event.k === 'break') return SHAKE.wallBroken;
  if (event.k !== 'take') return 0;
  if (event.b === 'base') return SHAKE.baseTaken;
  return isMine ? SHAKE.myBuilding : 0;
}

/** Is this place on the screen, or just beyond its edge? */
const isInSight = ({ cam, W: width, H: height }: Frame, x: number, y: number) =>
  Math.abs(x - cam.x) < width / 2 / cam.z + SIGHT_MARGIN &&
  Math.abs(y - cam.y) < height / 2 / cam.z + SIGHT_MARGIN;

/** Bits fly off where a base was taken or somebody is out. */
function throwBits(event: FallEvent, now: number) {
  const { count, spread } = event.k === 'out' ? BITS_OF_PLAYER : BITS_OF_BASE;
  for (let i = 0; i < count && effects.length < FULL_FOR.bit; i++) {
    const angle = Math.random() * TAU;
    const speed = SLOWEST_BIT + Math.random() * spread;
    effects.push({
      k: 'bit',
      x: event.x,
      y: event.y,
      vx: Math.cos(angle) * speed,
      vy: Math.sin(angle) * speed,
      radius: 3 + Math.random() * 6,
      o: ownerOfBit(event, i),
      since: now,
      lasts: 0.7 + Math.random() * 0.6,
    });
  }
}

/** Whose colour a bit has: the new owner's, and when somebody is out, two in three theirs. */
function ownerOfBit(event: FallEvent, i: number): PlayerId {
  if (event.k === 'take') return event.o;
  return i % 3 ? event.who : event.by;
}
