// Buildings and their shadows.
import * as Campaign from '../../campaign.ts';
import type { Seen } from '../../seen.ts';
import { RULES } from '../../sim.ts';
import type { Struct } from '../../sim/types.ts';
import { effects } from '../effect-list.ts';
import { overshoot } from '../maths.ts';
import { ageOf, BEAT_LASTS, beats } from '../motion.ts';
import { drawPiece, drawCrown, drawTowerInScaffolding } from '../pieces/piece.ts';
import { PIECE_PATHS } from '../pieces/inked-pieces.ts';
import { sizeOf } from '../pieces/piece-looks.ts';
import type { Stage } from '../stage.ts';
import type { PieceName } from '../types.ts';

/** How far a building with its shadow and crown reaches, for whether it is on the screen. */
const REACH = 130;
/** Where its shadow falls, away from the light in the north-west. */
const SHADOW_X = 7;
const SHADOW_Y = 10;

/** Seconds that a new building takes to come down, and how high above its place it begins. */
const LANDING_LASTS = 0.38;
const LANDS_FROM = 34;
/** How much bigger a building swells when it is taken, and when it trains a troop. */
const TAKEN_SWELL = 0.3;
const BEAT_SWELL = 0.07;

/** Everything that stands on the ground throws a shadow, away from the light like the hills and trees. */
export function drawBuildingShadows(stage: Stage) {
  const { g, s, palette, lookOf, pieceScale, isOnScreen } = stage;
  g.fillStyle = '#000';
  g.globalAlpha = palette.shade * 1.3;
  for (const struct of s.structs) {
    if (!isOnScreen(struct.x, struct.y, REACH)) continue;
    const look = lookOf(struct);
    const scale = sizeOf(look) * pieceScale(look);
    g.save();
    g.translate(struct.x + SHADOW_X, struct.y + SHADOW_Y);
    g.scale(scale, scale);
    g.fill(PIECE_PATHS[look].body);
    g.restore();
  }
  g.globalAlpha = 1;
}

/** The tower that somebody is putting up in a mission. */
export function drawRisingTower(stage: Stage) {
  const { g, s, palette, colourOf } = stage;
  const site = Campaign.isMissionWar(s) && Campaign.site(s);
  if (site) drawTowerInScaffolding(g, site, colourOf(site.o), palette);
}

/** Every building, as it lands, swells or is taken, with the crown on whichever its wearer has. */
export function drawBuildings(stage: Stage) {
  const { s, view, isOnScreen } = stage;
  for (const struct of s.structs) {
    const age = ageOf(struct, view.now); // before anything is left out, or it lands anew when the camera gets there
    if (isOnScreen(struct.x, struct.y, REACH)) drawBuilding(stage, struct, age);
  }
}

/** One building, which has been there for `age` seconds. */
function drawBuilding(stage: Stage, struct: Seen<Struct>, age: number) {
  const { g, s, view, palette, colourOf, lookOf, pieceScale, isMate } = stage;
  const landed = view.calm ? 1 : Math.min(1, age / LANDING_LASTS); // a share
  const y = struct.y - (landed < 1 ? LANDS_FROM * (1 - landed) ** 2 : 0);
  const growth = swellOf(stage, struct) * (landed < 1 ? 0.6 + 0.4 * overshoot(landed) : 1);
  const look = lookOf(struct);
  if (isMate(struct.o)) drawMateEdge(stage, struct.x, y, look, growth);
  drawPiece(g, look, struct.x, y, colourOf(struct.o), palette, growth * pieceScale(look));
  if (struct.o < 0 || struct.o !== s.crown) return;
  const isBase = struct.k === 'base';
  drawCrown(g, struct.x, struct.y - RULES[struct.k].r - (isBase ? 13 : 10), isBase ? 15 : 9, palette);
}

/** How many times its usual size a building has, from being taken just now and from training a troop. */
function swellOf({ view }: Stage, struct: Seen<Struct>): number {
  const { now } = view;
  const taking = effects.find((effect) => effect.id === struct.id && effect.k === 'take');
  const taken =
    taking && !view.calm
      ? 1 + TAKEN_SWELL * Math.sin(Math.min(1, (now - taking.since) / taking.lasts) * Math.PI)
      : 1;
  const beatAt = beats.get(struct.id);
  const beat = beatAt === undefined ? 0 : Math.sin(((now - beatAt) / BEAT_LASTS) * Math.PI) * BEAT_SWELL;
  return taken + beat;
}

/** The edge in your colour round a teammate's building, which goes on top of it. */
function drawMateEdge(
  { g, view, colourOf, pieceScale }: Stage,
  x: number,
  y: number,
  look: PieceName,
  growth: number,
) {
  const scale = sizeOf(look) * pieceScale(look);
  g.save();
  g.translate(x, y);
  g.scale(growth, growth);
  g.scale(scale, scale);
  g.strokeStyle = colourOf(view.me!);
  g.lineWidth = 6 + 11 / scale;
  g.stroke(PIECE_PATHS[look].body);
  g.restore();
}
