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
import { setStage } from './stage.ts';
import type { Flash, Frame } from './types.ts';

/** When the last frame was, by `View.now`. */
let lastFrameAt = 0;

/** Draws one frame: the war `s` as `view` has it, and everything the player has in hand. Takes in the events of `s.ev`, so call it once for each. */
export function draw(g: CanvasRenderingContext2D, s: SeenWar, view: Frame): void {
  const P = view.night ? DARK_PALETTE : LIGHT_PALETTE;
  const { cam, W, H, dpr, now } = view;
  const z = cam.z;
  takeInEvents(s, view);
  motion.shake *= Math.exp(-Math.min(0.1, now - lastFrameAt) * 5.5);
  lastFrameAt = now;
  if (motion.shake < 0.2) motion.shake = 0;
  const jx = motion.shake * Math.sin(now * 61);
  const jy = motion.shake * Math.sin(now * 47 + 2);
  const { night, red, soon } = skyOf(s);
  const flashes: Flash[] = night
    ? effects
        .filter((e) => e.k === 'boom' && now - e.t < e.d)
        .map((e): Flash => [e.x, e.y, RULES.strike.r * 4 * (1 - (now - e.t) / e.d)])
    : [];
  const lit = layGround(g, s, view, P, jx, jy, { night, soon }, flashes);
  g.setTransform(dpr * z, 0, 0, dpr * z, dpr * (W / 2 - cam.x * z + jx), dpr * (H / 2 - cam.y * z + jy));
  g.lineCap = 'round';
  g.lineJoin = 'round';
  const stage = setStage(g, s, view, P);
  const { halfWidth: mx, halfHeight: my } = stage;
  if (!lit) {
    drawCastleReach(g, s, view, P, [cam.x - mx, cam.y - my, cam.x + mx, cam.y + my]);
    if (night) layDarkness(g, s, view, night, flashes);
  }
  if (red) {
    g.globalAlpha = red * (view.night ? 0.13 * (1 - 0.62 * night) : 0.25 * (1 - 0.386 * night));
    g.fillStyle = view.night ? '#ffb98a' : '#f76700';
    g.fillRect(cam.x - mx * 1.1, cam.y - my * 1.1, mx * 2.2, my * 2.2);
    g.globalAlpha = 1;
  } // a red sky

  drawLastStands(stage);
  forgetPastMoves(now);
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

  // Screen-space overlays
  g.setTransform(dpr, 0, 0, dpr, 0, 0);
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
