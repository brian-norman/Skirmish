// Big moments land in the hand too, and wars alone hold their breath for a blink.
import type { SeenEvent } from '../seen.ts';
import { buzz } from './haptics.ts';
import { camera, learning, session, view, viewport } from './state.ts';
import { holdBreath } from './war-time.ts';

/** What the hand feels, in milliseconds: on, off and on. */
const BUZZES = {
  loss: [50, 50, 90],
  fall: [30, 40, 60],
  taken: 25,
  robbed: [20, 40, 20],
  explosion: 45,
  crate: [15, 40, 25],
  sideChange: [30, 50, 90],
  endgame: [30, 50, 30],
  lastStand: [40, 60, 40, 60, 40],
};

/** Somebody is out, or a base has changed hands and we had to do with it. */
const isFall = (event: SeenEvent) =>
  event.k === 'out' || (event.k === 'take' && event.b === 'base' && isAboutUs(event));

/** Whether we did it, or it was done to us. */
const isAboutUs = (event: SeenEvent) =>
  event.o === session.mySeat || event.was === session.mySeat || event.by === session.mySeat;

/** Somebody on the map changes sides, or joins one. */
const isSideChange = (event: SeenEvent) =>
  event.k === 'betray' || (event.k === 'join' && event.x !== undefined);

/** Whether a place on the map is on the screen, or not far off it. */
const isNearScreen = (x: number, y: number) =>
  Math.hypot(x - camera.x, y - camera.y) * camera.z < Math.max(viewport.width, viewport.height);

/** What the hand feels of this, or null. */
function buzzOf(event: SeenEvent): number | number[] | null {
  const isOurs = event.o === session.mySeat;
  if (isFall(event)) return event.was === session.mySeat ? BUZZES.loss : BUZZES.fall;
  if (isSideChange(event)) return BUZZES.sideChange;
  switch (event.k) {
    case 'boom':
      return isNearScreen(event.x, event.y) ? BUZZES.explosion : null;
    case 'take':
      if (!isAboutUs(event)) return null;
      return isOurs ? BUZZES.taken : BUZZES.robbed;
    case 'open':
      return isOurs ? BUZZES.crate : null;
    case 'final':
      return BUZZES.endgame;
    case 'drop':
      return event.kind === 'siege' ? BUZZES.endgame : null;
    case 'stand':
      return event.on && isOurs ? BUZZES.lastStand : null;
    default:
      return null;
  }
}

/** Lets the hand feel what has happened in this frame, and slows down the biggest of it. */
export function feelBigMoments() {
  for (const event of session.state.ev as SeenEvent[]) {
    const pattern = buzzOf(event);
    if (pattern !== null) buzz(pattern);
    const isTimeOurs = !session.online && !learning.lesson;
    if (!view.calm && (isSideChange(event) || (isFall(event) && isTimeOurs))) holdBreath();
  }
}
