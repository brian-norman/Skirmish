// What the coach, the practice map or a mission points at.
import { TAU } from '../maths.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';
import type { LineMark, RingMark, RoofMark } from '../types.ts';

/** How many times a second a ring beats, how far it runs out, in map units, and how far it is with reduced motion, a share. */
const BEATS = 0.8;
const BEAT_REACH = 22;
const CALM_BEAT = 0.4;

/** How far above a ring its words are, and above a roof the name on it, in pixels. */
const WORDS_ABOVE_RING = 34;
const NAME_ABOVE_ROOF = 18;
/** Names on roofs have their full size from this zoom on, and are never smaller than this. */
const FULL_NAME_FROM_ZOOM = 0.4;
const SMALLEST_NAME = 0.68;

/** The rings and lines that point at something. */
export function drawMarks(stage: Stage) {
  for (const mark of stage.view.marks || []) {
    if (mark.line) drawBuildLine(stage, mark);
    else if (mark.r) drawBeatingRing(stage, mark);
  }
}

/** A dotted line to build along. */
function drawBuildLine({ g, view, colourOf }: Stage, { line: [from, to] }: LineMark) {
  g.globalAlpha = 0.45;
  g.strokeStyle = colourOf(view.me!);
  g.lineWidth = 7;
  g.setLineDash([1, 14]);
  g.beginPath();
  g.moveTo(from[0], from[1]);
  g.lineTo(to[0], to[1]);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
}

/** A dotted ring, and another that runs out from it and fades. */
function drawBeatingRing({ g, view, palette }: Stage, { at: [x, y], r: radius }: RingMark) {
  const beat = view.calm ? CALM_BEAT : (view.now * BEATS) % 1;
  g.strokeStyle = palette.ink;
  g.lineWidth = 4;
  g.globalAlpha = 0.9 - beat * 0.9;
  g.beginPath();
  g.arc(x, y, radius + beat * BEAT_REACH, 0, TAU);
  g.stroke();
  g.globalAlpha = 0.6;
  g.lineWidth = 3;
  g.setLineDash([2, 10]);
  g.beginPath();
  g.arc(x, y, radius, 0, TAU);
  g.stroke();
  g.setLineDash([]);
  g.globalAlpha = 1;
}

/** The words above them, and the names on roofs. */
export function drawMarkNames(stage: Stage) {
  const { g, view, palette, screenX, screenY } = stage;
  for (const mark of view.marks || []) {
    if (!mark.tag) continue;
    if (mark.roof !== undefined) {
      drawRoofName(stage, mark);
      continue;
    }
    const [x, y] = mark.at;
    const wordsY = screenY(y - mark.r) - WORDS_ABOVE_RING;
    drawLabel(g, mark.tag, screenX(x), wordsY, palette.ink, palette.land, view.W);
  }
}

/** A name, right on the roof, and only where the place itself is in sight. */
function drawRoofName(stage: Stage, { at: [x, y], tag: name, roof }: RoofMark) {
  const { g, view, palette, farScale, screenX, screenY } = stage;
  const middle = screenX(x);
  if (middle <= 0 || middle >= view.W) return;
  const scale = Math.max(SMALLEST_NAME, Math.min(1, view.cam.z / FULL_NAME_FROM_ZOOM));
  g.save();
  g.translate(middle, screenY(y - roof * farScale) - NAME_ABOVE_ROOF * scale);
  g.scale(scale, scale);
  drawLabel(g, name, 0, 0, palette.ink, palette.land, 0);
  g.restore();
}
