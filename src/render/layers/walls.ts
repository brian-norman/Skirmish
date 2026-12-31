// Walls, and what is left of them.
import type { Seen } from '../../seen.ts';
import { RULES } from '../../sim.ts';
import type { Wall } from '../../sim/types.ts';
import { overshoot } from '../maths.ts';
import { ageOf, rattles } from '../motion.ts';
import type { Stage } from '../stage.ts';

/** How thick a wall is, and the edge in your colour round a teammate's, in map units. */
const THICKNESS = 8;
const MATE_EDGE = 14;
/** How far it reaches from its first end, for whether it is on the screen. */
const REACH = 60;
/** Seconds that a new wall takes to grow to its length. */
const RISE_LASTS = 0.25;
/** The share of a wall that shows even when it is almost broken. */
const LEAST_SOLID = 0.06;

/** Rubble: walls that will stand again at dawn unless somebody is in the way. */
export function drawRubble(stage: Stage) {
  const { g, s, colourOf } = stage;
  for (const player of s.players) {
    if (!player.rubble?.length) continue;
    g.beginPath();
    for (const [x1, y1, x2, y2] of player.rubble) {
      g.moveTo(x1, y1);
      g.lineTo(x2, y2);
    }
    g.globalAlpha = 0.55;
    g.strokeStyle = colourOf(player.id);
    g.lineWidth = 5;
    g.setLineDash([1, 9]);
    g.stroke();
    g.setLineDash([]);
    g.globalAlpha = 1;
  }
}

/** The edge in your colour round teammates' walls, which go on top of it. */
export function drawMateWalls(stage: Stage) {
  const { g, s, view, colourOf, isMate } = stage;
  if (!s.teams) return;
  g.beginPath();
  for (const wall of s.walls) {
    if (!isMate(wall.o)) continue;
    g.moveTo(wall.x1, wall.y1);
    g.lineTo(wall.x2, wall.y2);
  }
  g.strokeStyle = colourOf(view.me!);
  g.lineWidth = MATE_EDGE;
  g.stroke();
}

/** Walls: pale track, solid part shrinks with health. All tracks come first. */
export function drawWalls(stage: Stage) {
  const { g, s, view, isOnScreen } = stage;
  for (const isSolid of [false, true]) {
    for (const wall of s.walls) {
      // Before anything is left out, or it grows anew when the camera gets there
      const risen = view.calm ? 1 : Math.min(1, ageOf(wall, view.now) / RISE_LASTS);
      if (!isOnScreen(wall.x1, wall.y1, REACH)) continue;
      const isWhole = wall.hp >= RULES.wall.hp;
      if (isSolid || !isWhole) drawWall(stage, wall, isSolid, risen);
    }
  }
  g.globalAlpha = 1;
}

/** One wall, or the track that shows how long it was. `risen`: the share of its rise that is over. */
function drawWall({ g, view, colourOf }: Stage, wall: Seen<Wall>, isSolid: boolean, risen: number) {
  const rattle = rattles.has(wall.id) ? Math.sin(view.now * 90 + wall.id) * 1.8 : 0;
  const health = isSolid ? Math.max(LEAST_SOLID, wall.hp / RULES.wall.hp) : 1;
  const length = health * (risen < 1 ? Math.max(0.05, overshoot(risen)) : 1); // a share
  const middleX = (wall.x1 + wall.x2) / 2 + rattle;
  const middleY = (wall.y1 + wall.y2) / 2 - rattle;
  const halfX = ((wall.x2 - wall.x1) / 2) * length;
  const halfY = ((wall.y2 - wall.y1) / 2) * length;
  g.globalAlpha = isSolid ? 1 : 0.28;
  g.strokeStyle = colourOf(wall.o);
  g.lineWidth = THICKNESS;
  g.beginPath();
  g.moveTo(middleX - halfX, middleY - halfY);
  g.lineTo(middleX + halfX, middleY + halfY);
  g.stroke();
}
