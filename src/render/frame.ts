// One frame: the ground, the light on it, and all layers in their order.
import type { SeenWar } from '../seen.ts';
import { RULES } from '../sim.ts';
import { takeInEvents, effects } from './effect-list.ts';
import { drawCastleReach } from './ground/castle-reach.ts';
import { layDarkness } from './ground/darkness.ts';
import { skyOf } from './ground/sky.ts';
import { layGround } from './ground/tiles.ts';
import { drawAirstrikes } from './layers/airstrikes.ts';
import { drawBuildings, drawBuildingShadows, drawRisingTower } from './layers/buildings.ts';
import { drawAttackWarnings, drawCrateDirections } from './layers/edge-signs.ts';
import { drawEffects } from './layers/effects.ts';
import { drawGhost, drawGhostRefusal } from './layers/ghost.ts';
import { drawLastStands, drawMissionZone, drawTakeovers } from './layers/held-ground.ts';
import { drawMarkNames, drawMarks } from './layers/marks.ts';
import { drawNames, nameBearers } from './layers/names.ts';
import { drawGatherRing, drawLastOrder, drawPings, drawTouch } from './layers/orders.ts';
import { drawPracticeDuel } from './layers/practice-duel.ts';
import { drawFallingCrates, drawSiegeCountdowns, drawSupplyDrops } from './layers/supplies.ts';
import { drawTroops } from './layers/troops.ts';
import { drawMateWalls, drawRubble, drawWalls } from './layers/walls.ts';
import { beats, forgetPastMoves, lunges, motion, rattles } from './motion.ts';
import { LIGHT_PALETTE, DARK_PALETTE } from './palette.ts';
import { setStage, type Stage } from './stage.ts';
import type { Flash, Frame, ShownTroop } from './types.ts';

/** When the last frame was, by `View.now`. */
let lastFrameAt = 0;

/** How fast shaking dies down: this many times a second it falls to about a third (1 / e). */
const SHAKE_FADES = 5.5;
/** Shaking by fewer pixels than this is over. */
const LEAST_SHAKE = 0.2;
/** The longest time between two frames that counts, in seconds: after a pause the ground goes on shaking where it was. */
const LONGEST_FRAME = 0.1;
/** An explosion lights the ground this many times as far as it kills. */
const FLASH_REACH = 4;

/** Draws one frame: the war `s` as `view` has it, and everything the player has in hand. Takes in the events of `s.ev`, so call it once for each. */
export function draw(g: CanvasRenderingContext2D, s: SeenWar, view: Frame): void {
  const palette = view.night ? DARK_PALETTE : LIGHT_PALETTE;
  const { cam, W: width, H: height, dpr, now } = view;
  const zoom = cam.z;
  takeInEvents(s, view);
  calmGround(now);
  const shakeX = motion.shake * Math.sin(now * 61);
  const shakeY = motion.shake * Math.sin(now * 47 + 2);
  const { night, red, soon } = skyOf(s);
  const flashes = night ? flashesOf(now) : [];
  const isLit = layGround(g, s, view, palette, shakeX, shakeY, { night, soon }, flashes);
  g.setTransform(
    dpr * zoom,
    0,
    0,
    dpr * zoom,
    dpr * (width / 2 - cam.x * zoom + shakeX),
    dpr * (height / 2 - cam.y * zoom + shakeY),
  );
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const stage = setStage(g, s, view, palette);
  if (!isLit) {
    const { halfWidth, halfHeight } = stage;
    drawCastleReach(g, s, view, palette, [
      cam.x - halfWidth,
      cam.y - halfHeight,
      cam.x + halfWidth,
      cam.y + halfHeight,
    ]);
    if (night) layDarkness(g, s, view, night, flashes);
  }
  if (red) layRedSky(stage, red, night);
  const sides = drawMapLayers(stage);
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
  drawScreenLayers(stage, sides);
}

/** Lets the shaking of the ground die down, by the time since the last frame. */
function calmGround(now: number) {
  motion.shake *= Math.exp(-Math.min(LONGEST_FRAME, now - lastFrameAt) * SHAKE_FADES);
  lastFrameAt = now;
  if (motion.shake < LEAST_SHAKE) motion.shake = 0;
}

/** The explosions that light the ground, each less far as it fades. */
const flashesOf = (now: number) =>
  effects
    .filter((effect) => effect.k === 'boom' && now - effect.since < effect.lasts)
    .map(({ x, y, since, lasts }): Flash => [
      x,
      y,
      RULES.strike.r * FLASH_REACH * (1 - (now - since) / lasts),
    ]);

/** A red sky over all that is on the screen, paler the darker the night is. */
function layRedSky({ g, view, halfWidth, halfHeight }: Stage, red: number, night: number) {
  const { cam } = view;
  g.globalAlpha = red * (view.night ? 0.13 * (1 - 0.62 * night) : 0.25 * (1 - 0.386 * night));
  g.fillStyle = view.night ? '#ffb98a' : '#f76700';
  g.fillRect(cam.x - halfWidth * 1.1, cam.y - halfHeight * 1.1, halfWidth * 2.2, halfHeight * 2.2);
  g.globalAlpha = 1;
}

/** What lies and moves on the map, measured in map units. Returns the troops that were drawn, by player. */
function drawMapLayers(stage: Stage): ShownTroop[][] {
  drawLastStands(stage);
  forgetPastMoves(stage.view.now);
  drawRubble(stage);
  drawMateWalls(stage);
  drawWalls(stage);
  drawMissionZone(stage);
  drawSupplyDrops(stage);
  drawTakeovers(stage);
  drawBuildingShadows(stage);
  drawRisingTower(stage);
  drawBuildings(stage);
  const sides = drawTroops(stage);
  drawAirstrikes(stage);
  drawLastOrder(stage);
  drawEffects(stage);
  drawFallingCrates(stage);
  drawPings(stage);
  drawMarks(stage);
  drawGhost(stage);
  return sides;
}

/** What is laid over the map, measured in pixels of the screen. */
function drawScreenLayers(stage: Stage, sides: ShownTroop[][]) {
  drawNames(stage, sides);
  drawGhostRefusal(stage);
  drawTouch(stage);
  drawGatherRing(stage);
  drawMarkNames(stage);
  drawPracticeDuel(stage);
  drawSiegeCountdowns(stage);
  drawCrateDirections(stage);
  drawAttackWarnings(stage);
}

/** Forgets every effect and little movement, for another war. */
export function clear(): void {
  effects.length = 0;
  motion.shake = 0;
  motion.firstSeen = new WeakMap();
  motion.hopAt = new WeakMap();
  lunges.clear();
  rattles.clear();
  beats.clear();
  nameBearers.clear();
}
