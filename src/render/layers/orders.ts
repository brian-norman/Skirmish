// What the player's hand does to the map: gathering troops, tapping, and the last order.
import { TAU } from '../maths.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';
import type { Goal, Trail } from '../types.ts';

/** How long each of these is seen, in seconds. */
const STREAK_LASTS = 0.5;
const PING_LASTS = 0.7;
const TOUCH_GROWS_IN = 0.17;
const COUNT_JUMPS_FOR = 0.16;

/** The least room between the top of the screen and the middle of the number above a ring, in pixels. */
const COUNT_FROM_TOP = 26;

/** Your last order: a streak from the troops to the spot, and a mark that stays until they get there. */
export function drawLastOrder(stage: Stage) {
  const { goal, trail, now, calm } = stage.view;
  if (goal) drawGoal(stage, goal);
  if (trail && now - trail.t < STREAK_LASTS && !calm) drawStreak(stage, trail);
}

/** The dashed ring round where they were sent. */
function drawGoal({ g, view, colourOf }: Stage, goal: Goal) {
  g.globalAlpha = 0.75;
  g.strokeStyle = colourOf(view.me!);
  g.lineWidth = 3;
  g.setLineDash([5, 7]);
  g.lineDashOffset = view.calm ? 0 : -view.now * 16;
  g.beginPath();
  g.arc(goal.x, goal.y, goal.r, 0, TAU);
  g.stroke();
  g.setLineDash([]);
  g.lineDashOffset = 0;
  g.globalAlpha = 1;
}

/** The streak, whose head runs ahead of its tail. */
function drawStreak({ g, view, colourOf }: Stage, trail: Trail) {
  const share = (view.now - trail.t) / STREAK_LASTS;
  const head = 1 - (1 - Math.min(1, share * 1.6)) ** 3;
  const tail = Math.max(0, share * 1.5 - 0.5);
  const wayX = trail.x - trail.x0;
  const wayY = trail.y - trail.y0;
  g.globalAlpha = 0.55 * (1 - share);
  g.strokeStyle = colourOf(view.me!);
  g.lineWidth = 10 * (1 - share) + 2;
  g.beginPath();
  g.moveTo(trail.x0 + wayX * tail, trail.y0 + wayY * tail);
  g.lineTo(trail.x0 + wayX * head, trail.y0 + wayY * head);
  g.stroke();
  g.globalAlpha = 1;
}

/** A ring that closes round each place just tapped. */
export function drawPings(stage: Stage) {
  const { g, view, palette } = stage;
  const { z: zoom } = view.cam;
  for (const ping of view.pings) {
    const share = (view.now - ping.t) / PING_LASTS;
    if (share >= 1) continue;
    g.globalAlpha = 1 - share;
    g.strokeStyle = palette.ink;
    g.lineWidth = 3 / zoom;
    g.beginPath();
    g.arc(ping.x, ping.y, (24 - 18 * share) / zoom, 0, TAU);
    g.stroke();
    g.globalAlpha = 1;
  }
}

/** Something under the finger from the first moment. */
export function drawTouch(stage: Stage) {
  const { g, view, colourOf } = stage;
  const { touch } = view;
  if (!touch || view.gather) return;
  const share = Math.min(1, (view.now - touch.t) / TOUCH_GROWS_IN);
  g.globalAlpha = 0.35 * share;
  g.strokeStyle = colourOf(view.me!);
  g.lineWidth = 4;
  g.beginPath();
  g.arc(touch.x, touch.y, 44 - 28 * share, 0, TAU);
  g.stroke();
  g.globalAlpha = 1;
}

/** The ring that a finger held down draws round troops, and how many it has. */
export function drawGatherRing(stage: Stage) {
  const { g, view, palette, colourOf } = stage;
  const ring = view.gather;
  if (!ring) return;
  const colour = colourOf(view.me!);
  g.beginPath();
  g.arc(ring.sx, ring.sy, ring.r, 0, TAU);
  g.globalAlpha = 0.13;
  g.fillStyle = colour;
  g.fill();
  g.globalAlpha = 1;
  g.lineWidth = 3;
  g.strokeStyle = colour;
  g.stroke();
  const jump = view.calm ? 0 : Math.max(0, 1 - (view.now - (ring.t || 0)) / COUNT_JUMPS_FOR) * 0.28;
  const countY = Math.max(COUNT_FROM_TOP + (view.top || 0), Math.min(ring.sy - ring.r - 20, ring.sy - 74));
  g.save();
  g.translate(ring.sx, countY);
  g.scale(1.25 + jump, 1.25 + jump);
  drawLabel(g, String(view.sel.size), 0, 0, palette.ink, palette.land, 0);
  g.restore();
}
