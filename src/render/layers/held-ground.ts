// Ground that somebody holds or is taking: round a last stand, in a mission, and round a building.
import type { Seen } from '../../seen.ts';
import { NOBODY, RULES } from '../../sim.ts';
import type { Struct } from '../../sim/types.ts';
import { TAU, TWELVE_O_CLOCK } from '../maths.ts';
import type { Stage } from '../stage.ts';

/** How far the dial of a takeover reaches beyond the building, in map units. */
const DIAL_BEYOND = 19;

/** A last stand: the ground where its troops roll an extra die. */
export function drawLastStands(stage: Stage) {
  const { s } = stage;
  for (const player of s.players) {
    if (!player.stand) continue;
    for (const struct of s.structs) {
      if (struct.k === 'base' && struct.o === player.id) drawLastStand(stage, struct);
    }
  }
}

/** The dashed ring that beats round a base whose owner makes a last stand. */
function drawLastStand({ g, view, colourOf }: Stage, base: Seen<Struct>) {
  const reach = RULES.stand.aura;
  const beat = view.calm ? 0.5 : 0.5 + 0.5 * Math.sin(view.now * 4);
  g.globalAlpha = 0.12;
  g.fillStyle = colourOf(base.o);
  g.beginPath();
  g.arc(base.x, base.y, reach, 0, TAU);
  g.fill();
  g.globalAlpha = 0.45 + 0.4 * beat;
  g.strokeStyle = colourOf(base.o);
  g.lineWidth = 5;
  g.setLineDash([22, 14]);
  g.lineDashOffset = view.calm ? 0 : -view.now * 14;
  g.beginPath();
  g.arc(base.x, base.y, reach, 0, TAU);
  g.stroke();
  g.setLineDash([]);
  g.lineDashOffset = 0;
  g.globalAlpha = 1;
}

/** A mission's ground to hold: the arc shows how far along whoever stands there is. */
export function drawMissionZone(stage: Stage) {
  const { g, s, palette, colourOf } = stage;
  const zone = s.mission?.zone;
  if (!zone) return;
  const { x, y, r: radius, who: holder = NOBODY, k: share = 0 } = zone;
  const colour = holder >= 0 ? colourOf(holder) : palette.ink;
  g.globalAlpha = 0.12;
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, radius, 0, TAU);
  g.fill();
  g.globalAlpha = 0.8;
  g.strokeStyle = colour;
  g.lineWidth = 3;
  g.setLineDash([3, 9]);
  g.stroke();
  g.setLineDash([]);
  if (share > 0 && holder >= 0) {
    g.lineWidth = 9;
    g.lineCap = 'butt';
    g.beginPath();
    g.arc(x, y, radius, TWELVE_O_CLOCK, TWELVE_O_CLOCK + TAU * Math.min(1, share));
    g.stroke();
    g.lineCap = 'round';
  }
  g.globalAlpha = 1;
}

/** Every building that somebody is taking. */
export function drawTakeovers(stage: Stage) {
  for (const struct of stage.s.structs) if (struct.capBy >= 0) drawTakeover(stage, struct);
}

/** Takeover dial: fills clockwise from twelve in the attacker's colour. The dotted ring is how near one must be. */
function drawTakeover({ g, colourOf }: Stage, { x, y, k: kind, capBy: taker, cap: share }: Seen<Struct>) {
  const dial = RULES[kind].r + DIAL_BEYOND;
  const colour = colourOf(taker);
  g.setLineDash([3, 9]);
  g.lineWidth = 2;
  g.strokeStyle = colour;
  g.globalAlpha = 0.6;
  g.beginPath();
  g.arc(x, y, RULES[kind].attackRadius, 0, TAU);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 0.28;
  g.fillStyle = colour;
  g.beginPath();
  g.arc(x, y, dial, 0, TAU);
  g.fill();
  g.globalAlpha = 1;
  g.beginPath();
  g.moveTo(x, y);
  g.arc(x, y, dial, TWELVE_O_CLOCK, TWELVE_O_CLOCK + TAU * share);
  g.closePath();
  g.fill();
}
