// Painting what lies on the land: hills and forests.
import type { SeenWar } from '../../seen.ts';
import type { Circle } from '../../sim/types.ts';
import { TAU } from '../maths.ts';
import type { Box, Crack, Palette, Relief, Terrace, Trees } from '../types.ts';
import { paintCountryside } from './countryside.ts';
import { FIR_PARTS, reliefOf, treesOf } from './landforms.ts';

/** From farther off than this zoom small things cannot be seen, and cost time. */
const DETAIL_ZOOM = 0.45;

/** How far what is drawn may stick out of its own place, in map units: a hill or forest, a crack, a tuft and a tree. */
const CIRCLE_MARGIN = 24;
const CRACK_MARGIN = 20;
const TUFT_MARGIN = 10;
const TREE_MARGIN = 26;

/** Where the shadow of a terrace falls, in times its drop. It is short enough to stay on the terrace below. */
const TERRACE_SHADOW_X = 0.7;
const TERRACE_SHADOW_Y = 1.5;

/** How wide the lines are, in map units: round hills and forests, and of cracks and grass. */
const EDGE_WIDTH = 2.4;
const FINE_WIDTH = 1.8;

/** Whether this zoom is near enough for cracks, grass, tree trunks and strokes on the water. */
export const showsDetail = (zoom: number) => zoom > DETAIL_ZOOM;

/** The places of a list that lie in a box, or up to `margin` beyond it. */
const placesIn = <Spot extends readonly number[]>(spots: Spot[], [x0, y0, x1, y1]: Box, margin: number) =>
  spots.filter(
    (spot) =>
      spot[0] > x0 - margin && spot[0] < x1 + margin && spot[1] > y0 - margin && spot[1] < y1 + margin,
  );

/** The circles of a list that reach into a box, with what sticks out of them. */
const circlesIn = <Ring extends Circle | Terrace>(rings: Ring[], [x0, y0, x1, y1]: Box) =>
  rings.filter(
    ([x, y, radius]) =>
      x + radius > x0 - CIRCLE_MARGIN &&
      x - radius < x1 + CIRCLE_MARGIN &&
      y + radius > y0 - CIRCLE_MARGIN &&
      y - radius < y1 + CIRCLE_MARGIN,
  );

/** Adds a circle to the path. */
function traceCircle(g: CanvasRenderingContext2D, x: number, y: number, radius: number) {
  g.moveTo(x + radius, y);
  g.arc(x, y, radius, 0, TAU);
}

/**
 * The country, hills and forests. `box` is the part of the map to draw: what lies outside it is left out. From far off (`zoom`) the small things
 * cannot be seen, and are left out too.
 */
export function paintLand(g: CanvasRenderingContext2D, s: SeenWar, palette: Palette, zoom: number, box: Box) {
  const isDetailed = showsDetail(zoom);
  if (s.woods.length || s.hills.length || s.lakes.length) paintCountryside(g, s, palette);
  if (s.hills.length) {
    const { steps, tufts } = reliefOf(s.hills);
    steps.forEach((step, level) => paintTerraces(g, step, level, palette, box, isDetailed));
    if (isDetailed) paintTufts(g, placesIn(tufts, box, TUFT_MARGIN), palette);
  }
  const woods = circlesIn(s.woods, box);
  if (woods.length) {
    paintForestFloor(g, woods, palette);
    paintFirs(g, placesIn(treesOf(s.woods).all, box, TREE_MARGIN), palette, isDetailed);
  }
}

/** The terraces of all hills at one level, counted from the lowest up: shadow, rock face and flat top. */
function paintTerraces(
  g: CanvasRenderingContext2D,
  step: Relief['steps'][number],
  level: number,
  palette: Palette,
  box: Box,
  isDetailed: boolean,
) {
  const rings = circlesIn(step.rings, box);
  if (!rings.length) return;
  g.globalAlpha = palette.shade;
  g.fillStyle = '#000';
  g.beginPath();
  for (const [x, y, radius, drop] of rings) {
    traceCircle(g, x + drop * TERRACE_SHADOW_X, y + drop * TERRACE_SHADOW_Y, radius);
  }
  g.fill();
  g.globalAlpha = 1;

  g.fillStyle = palette.cliff[level];
  g.beginPath();
  for (const [x, y, radius, drop] of rings) {
    traceCircle(g, x, y, radius);
    traceCircle(g, x, y + drop, radius);
    g.rect(x - radius, y, radius * 2, drop);
  }
  g.fill();
  g.strokeStyle = palette.crag;
  if (isDetailed) paintCracks(g, placesIn(step.cracks, box, CRACK_MARGIN));

  g.lineWidth = EDGE_WIDTH;
  g.beginPath();
  for (const [x, y, radius] of rings) traceCircle(g, x, y, radius);
  g.stroke();
  g.fillStyle = palette.hill[level];
  g.fill();
}

/** Cracks in a rock face, in the colour that is set. */
function paintCracks(g: CanvasRenderingContext2D, cracks: Crack[]) {
  g.lineWidth = FINE_WIDTH;
  g.beginPath();
  for (const [x, y, dx, dy] of cracks) {
    g.moveTo(x, y);
    g.lineTo(x + dx, y + dy);
  }
  g.stroke();
}

/** Tufts of grass, three blades each. */
function paintTufts(g: CanvasRenderingContext2D, tufts: Relief['tufts'], palette: Palette) {
  g.strokeStyle = palette.tuft;
  g.lineWidth = FINE_WIDTH;
  g.beginPath();
  for (const [x, y] of tufts) {
    g.moveTo(x - 4, y - 3);
    g.lineTo(x - 1, y + 2);
    g.moveTo(x, y - 5);
    g.lineTo(x, y + 2);
    g.moveTo(x + 4, y - 3);
    g.lineTo(x + 1, y + 2);
  }
  g.stroke();
}

/** The floor of the forests, and the line round it. */
function paintForestFloor(g: CanvasRenderingContext2D, woods: Circle[], palette: Palette) {
  g.strokeStyle = palette.copse;
  g.lineWidth = EDGE_WIDTH;
  g.beginPath();
  for (const [x, y, radius] of woods) traceCircle(g, x, y, radius);
  g.stroke();
  g.fillStyle = palette.wood;
  g.fill();
}

/** The trees, one part of all of them after another. */
function paintFirs(g: CanvasRenderingContext2D, firs: Trees['all'], palette: Palette, isDetailed: boolean) {
  if (isDetailed) {
    g.globalAlpha = palette.shade;
    paintFirPart(g, firs, 'shade', '#000');
    g.globalAlpha = 1;
    paintFirPart(g, firs, 'trunk', palette.bark);
  }
  const [litColour, dimColour] = palette.tree;
  paintFirPart(g, firs, 'lit', litColour);
  paintFirPart(g, firs, 'dim', dimColour);
}

/** One part of every tree, in one colour. */
function paintFirPart(
  g: CanvasRenderingContext2D,
  firs: Trees['all'],
  part: keyof typeof FIR_PARTS,
  colour: string,
) {
  const outline = FIR_PARTS[part];
  g.fillStyle = colour;
  g.beginPath();
  for (const [x, y, size] of firs) {
    for (let i = 0; i < outline.length; i++) {
      const [dx, dy] = outline[i];
      if (i === 0) g.moveTo(x + dx * size, y + dy * size);
      else g.lineTo(x + dx * size, y + dy * size);
    }
    g.closePath();
  }
  g.fill();
}
