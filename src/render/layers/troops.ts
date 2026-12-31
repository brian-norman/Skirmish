// Troops.
import type { Seen } from '../../seen.ts';
import * as Sim from '../../sim.ts';
import type { PlayerId, Troop } from '../../sim/types.ts';
import { overshoot, TAU } from '../maths.ts';
import { ageOf, LUNGE_LASTS, lunges, motion } from '../motion.ts';
import { GOLD } from '../palette.ts';
import type { Stage } from '../stage.ts';
import type { ShownTroop } from '../types.ts';

/** The radius of a troop, and of the edge round one that stands out, in map units. */
const BODY = 6.4;
const EDGE = 9;
const SIEGE_EDGE = 10.5;
/** How far a troop with everything on it reaches, for whether it is on the screen. */
const REACH = 30;

/** Below these zooms the pips, and the finer lines, are too small to see. */
const PIPS_FROM_ZOOM = 0.55;
const LINES_FROM_ZOOM = 0.45;

/** Seconds that a new troop takes to grow to its size, and that a hop takes. */
const ARRIVAL_LASTS = 0.28;
const HOP_LASTS = 0.24;
/** When a troop that never hopped did so, long enough before any frame. */
const NEVER = -9;
/** How far a lunge goes, in map units, and the share of its time in which it gets there. */
const LUNGE_REACH = 6;
const LUNGE_OUT = 0.35;

/**
 * Troops, by colour. The pip shows which way they face. Each is a circle of its own: many in one path are far slower to fill. Rivals in a forest are
 * left out until one of ours is close. Someone watching, or already beaten, sees everything. Returns those that were drawn, by player.
 */
export function drawTroops(stage: Stage): ShownTroop[][] {
  const { g, s, view, palette, colourOf, isMate } = stage;
  const { z: zoom } = view.cam;
  const sides = s.players.map((): ShownTroop[] => []);
  const shown = troopsInSight(stage, sides);
  if (view.sel.size) {
    const picked = shown.filter(({ troop }) => view.sel.has(troop.id));
    fillDiscs(g, picked, EDGE, palette.ink);
  }
  drawSiegeEdges(stage, sides);
  if (s.teams) {
    const mates = shown.filter(({ troop }) => isMate(troop.o));
    fillDiscs(g, mates, EDGE, colourOf(view.me!));
  }
  if (zoom > LINES_FROM_ZOOM) {
    for (const player of s.players) drawSpeedLines(stage, sides[player.id], player.id);
  }
  for (const player of s.players) fillDiscs(g, sides[player.id], BODY, colourOf(player.id));
  if (zoom > PIPS_FROM_ZOOM) drawPips(g, shown);
  return sides;
}

// ---- who is drawn, and where -------------------------------------------------------

/** All troops that can be seen on the screen, where they are in this frame. Adds each to the list of its player in `sides`, too. */
function troopsInSight({ s, view, isOnScreen }: Stage, sides: ShownTroop[][]): ShownTroop[] {
  const { now, lerp } = view;
  const isPlaying = view.me !== null && s.over === null && s.players[view.me].alive;
  const shown: ShownTroop[] = [];
  for (const troop of s.troops) {
    let x = troop.px + (troop.x - troop.px) * lerp;
    let y = troop.py + (troop.y - troop.py) * lerp;
    if (!isOnScreen(x, y, REACH)) {
      ageOf(troop, now); // or it would pop up as if new when the camera gets there
      continue;
    }
    if (isPlaying && Sim.hidden(s, troop, view.me)) continue;
    const lunge = lunges.size ? lunges.get(troop.id) : undefined;
    if (lunge) {
      const distance = lungeAt((now - lunge[0]) / LUNGE_LASTS);
      x += distance * lunge[1];
      y += distance * lunge[2];
    }
    const seen = { troop, x, y, growth: view.calm ? 1 : growthOf(troop, now) };
    shown.push(seen);
    sides[troop.o].push(seen);
  }
  return shown;
}

/** How far out of its place a lunge takes a troop, at this share of its time: there quickly, and back slowly. */
const lungeAt = (share: number) =>
  share < LUNGE_OUT ? (LUNGE_REACH * share) / LUNGE_OUT : (LUNGE_REACH * (1 - share)) / (1 - LUNGE_OUT);

/** How many times its usual size a troop has: it grows as it arrives, and swells as it hops. */
function growthOf(troop: Seen<Troop>, now: number): number {
  const age = ageOf(troop, now);
  const sinceHop = now - (motion.hopAt.get(troop) ?? NEVER);
  const arrived = age < ARRIVAL_LASTS ? Math.max(0.05, overshoot(age / ARRIVAL_LASTS)) : 1;
  const isHopping = sinceHop > 0 && sinceHop < HOP_LASTS;
  return arrived * (isHopping ? 1 + 0.38 * Math.sin((sinceHop / HOP_LASTS) * Math.PI) : 1);
}

// ---- what is drawn of them -----------------------------------------------------------

/** A disc for each of these troops. */
function fillDiscs(g: CanvasRenderingContext2D, troops: ShownTroop[], radius: number, colour: string) {
  g.fillStyle = colour;
  for (const { x, y, growth } of troops) {
    g.beginPath();
    g.arc(x, y, radius * growth, 0, TAU);
    g.fill();
  }
}

/** Siege power: a golden edge, for everyone to see. */
function drawSiegeEdges({ g, s, view, palette }: Stage, sides: ShownTroop[][]) {
  for (const player of s.players) {
    if (!Sim.sieging(s, player.id)) continue;
    const radius = SIEGE_EDGE + (view.calm ? 0 : Math.sin(view.now * 5) * 0.9);
    if (view.cam.z > LINES_FROM_ZOOM) fillDiscs(g, sides[player.id], radius + 1.2, palette.ink);
    fillDiscs(g, sides[player.id], radius, GOLD);
  }
}

/** Speed lines behind anyone of this player who is ready to charge. */
function drawSpeedLines({ g, s, colourOf }: Stage, troops: ShownTroop[], owner: PlayerId) {
  let isAnyReady = false;
  g.beginPath();
  for (const { troop, x, y } of troops) {
    const isMoving = troop.x !== troop.px || troop.y !== troop.py;
    if (!isMoving || !Sim.charging(s, troop)) continue;
    isAnyReady = true;
    const aheadX = Math.cos(troop.a);
    const aheadY = Math.sin(troop.a);
    g.moveTo(x - aheadX * 8, y - aheadY * 8);
    g.lineTo(x - aheadX * 17, y - aheadY * 17);
  }
  if (!isAnyReady) return;
  g.strokeStyle = colourOf(owner);
  g.lineWidth = 3;
  g.globalAlpha = 0.6;
  g.stroke();
  g.globalAlpha = 1;
}

/** The white pip on each troop, on the side it faces. */
function drawPips(g: CanvasRenderingContext2D, troops: ShownTroop[]) {
  g.fillStyle = '#fff';
  for (const { troop, x, y } of troops) {
    g.beginPath();
    g.arc(x + Math.cos(troop.a) * 2.9, y + Math.sin(troop.a) * 2.9, 1.9, 0, TAU);
    g.fill();
  }
}
