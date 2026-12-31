// Picking up troops, and sending them.
import { Music } from '../music.ts';
import * as Render from '../render.ts';
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Struct, Troop } from '../sim/types.ts';
import * as Lesson from '../tutorial.ts';
import { mapX, mapY } from './camera.ts';
import { giveCommand, roundToTenth } from './commands.ts';
import { $ } from './elements.ts';
import { SMALLEST_RING, bunchAround, grownRing, troopsNear } from './gather-ring.ts';
import { buzz } from './haptics.ts';
import { noteSlip } from './lesson-card.ts';
import { refuse } from './refusal.ts';
import { camera, hand, learning, session, view, viewport } from './state.ts';
import { finishTip } from './tips.ts';
import type { MapPress } from './types.ts';

/** How long the hand feels it, in milliseconds. */
const PICK_UP_BUZZ = 10;
const SEND_BUZZ = 14;
const TICK_BUZZ = 6;

/** The places of `TIPS` that are done by this. */
const TIP_GATHER = 0;
const TIP_SEND = 1;

/** How many troops it sounds like, whatever their number. */
const SOUNDS_LIKE_ALL = 7;
const SOUNDS_LIKE_A_BUNCH = 4;

/** Everyone we have. */
const ourTroops = () => session.state.troops.filter((troop) => troop.o === session.mySeat);

/** Lets go of the troops that are picked up. */
export const clearSelection = () => {
  if (view.sel.size) Music.touch('release');
  view.sel = new Set();
};

/** Picks up these troops, all at once. */
function pickUp(troops: Troop[], soundsLike: number) {
  view.sel = new Set(troops.map((troop) => troop.id));
  Render.hop(troops, view.now);
  Music.touch('gather', soundsLike);
  buzz(PICK_UP_BUZZ);
  finishTip(TIP_GATHER);
}

/** Picks up everyone. */
export const selectAll = () => {
  hand.tool = null;
  pickUp(ourTroops(), SOUNDS_LIKE_ALL);
};

/** The radius of the ring round where troops were sent, in map units: round the building, or large enough for all of them. */
const goalRadius = (struct: Struct | undefined, count: number) =>
  Math.max(16, struct ? RULES[struct.k].r + 14 : Math.sqrt(count * 58) + 10);

/** Shows on the map where troops were sent, and from where. */
function markOrder(troops: Troop[], struct: Struct | undefined, x: number, y: number) {
  const count = troops.length || 1;
  view.pings.push({ x, y, t: view.now });
  view.trail = {
    x0: troops.reduce((sum, troop) => sum + troop.x, 0) / count,
    y0: troops.reduce((sum, troop) => sum + troop.y, 0) / count,
    x,
    y,
    t: view.now,
  };
  view.goal = { x, y, r: goalRadius(struct, count), t: view.now, ids: view.sel };
}

/** Sends the troops that are picked up to where the finger came down. */
export function sendTroops(press: MapPress) {
  const x = roundToTenth(mapX(press.x));
  const y = roundToTenth(mapY(press.y));
  // They stay selected, for another try
  if (Sim.offMap(session.state, x, y)) return refuse('off');

  const struct = Sim.structAt(session.state, x, y);
  const [dryX, dryY] = Sim.ashore(session.state, x, y);
  const troops = session.state.troops.filter((troop) => view.sel.has(troop.id));
  const isEveryone = (troops.length || 1) === Sim.troopCount(session.state, session.mySeat);
  if (!giveCommand(['go', x, y, isEveryone ? '*' : Sim.pack(view.sel)])) return;

  markOrder(troops, struct, struct ? struct.x : dryX, struct ? struct.y : dryY);
  view.sel = new Set(); // an order lets go of the troops, so the next tap starts afresh
  Render.hop(troops, view.now);
  Music.touch('send', troops.length);
  buzz(SEND_BUZZ);
  Music.accent('send', troops.length);
  finishTip(TIP_SEND);
}

/** How near to a troop a tap has to be, in pixels. */
const TAP_REACH_PX = { finger: 26, mouse: 14 };

/** Our troops under this finger, or near enough. */
export const troopsUnderFinger = (press: MapPress) =>
  troopsNear(
    ourTroops(),
    mapX(press.x),
    mapY(press.y),
    (press.touch ? TAP_REACH_PX.finger : TAP_REACH_PX.mouse) / camera.z,
  );

/** Shakes Select all, for somebody who tapped where nobody is. */
function pointAtSelectAll() {
  if (!view.goal) noteSlip('tap');
  Music.touch('no');
  const button = $('allBtn');
  button.classList.remove('wiggle');
  void button.offsetWidth; // or the browser does not see that it was gone, and does not shake it again
  button.classList.add('wiggle');
}

/** A quick tap on your own troops picks up the bunch around the finger. On empty ground it points at Select all. */
export function pickUpTroops(press: MapPress) {
  const ours = ourTroops();
  const touched = troopsUnderFinger(press);
  if (touched.length) pickUp(bunchAround(touched, ours), SOUNDS_LIKE_A_BUNCH);
  else if (ours.length) pointAtSelectAll();
}

/** From when on a finger that stays where it is shows that it is felt, in seconds. */
const TOUCH_SECONDS = 0.05;
/** From when on it gathers troops, and is no longer a tap. */
const HOLD_SECONDS = 0.17;
/** The shortest time between two sounds of troops being caught, in seconds. */
const TICK_SECONDS = 0.055;

/** A finger that waits is shown, and turns into a ring once it has waited for long enough. */
function watchWaitingFinger(press: MapPress) {
  const waited = view.now - press.t;
  if (waited > TOUCH_SECONDS) view.touch = { x: press.x, y: press.y, t: press.t };
  const isStagedFight = learning.lesson && Lesson.STEPS[learning.lesson.i].still;
  if (waited > HOLD_SECONDS && !isStagedFight) {
    press.mode = 'gather';
    press.r = SMALLEST_RING;
  }
}

/** Lets the player hear and feel troops being caught, a little higher each time. */
function feelCatch(press: MapPress) {
  if (view.now - (press.tick || 0) <= TICK_SECONDS) return;
  press.tick = view.now;
  press.count = (press.count ?? -1) + 1;
  Music.touch('gather', press.count);
  buzz(TICK_BUZZ);
}

/** Picks up our troops inside the ring, and no others. Those who were not in it before hop. */
function catchTroops(press: MapPress, radius: number) {
  const inside = troopsNear(ourTroops(), mapX(press.x), mapY(press.y), radius / camera.z);
  view.sel = new Set(inside.map((troop) => troop.id));
  const caughtBefore = (press.got ||= new Set());
  const fresh = inside.filter((troop) => !caughtBefore.has(troop.id));
  if (!fresh.length) return;
  for (const troop of fresh) caughtBefore.add(troop.id);
  Render.hop(fresh, view.now);
  press.pop = view.now;
  feelCatch(press);
}

/** While a finger is held down, a ring grows round it and picks up our troops inside. Called every frame. */
export function growGatherRing(seconds: number) {
  const { press } = hand;
  if (!press || press.wall) return;
  if (press.mode === 'wait') watchWaitingFinger(press);
  if (press.mode !== 'gather') return;
  press.r = grownRing(press.r ?? SMALLEST_RING, seconds, viewport);
  catchTroops(press, press.r);
  view.gather = { sx: press.x, sy: press.y, r: press.r, t: press.pop };
}

/** Connects the two buttons above the tray. */
export function wireSelection() {
  $('selChip').onclick = clearSelection;
  $('allBtn').onclick = selectAll;
}
