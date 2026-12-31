// Buildings and their shadows.
import * as Campaign from '../../campaign.ts';
import { RULES } from '../../sim.ts';
import { effects } from '../effect-list.ts';
import { overshoot } from '../maths.ts';
import { ageOf, beats } from '../motion.ts';
import { drawPiece, drawCrown, drawTowerInScaffolding } from '../pieces/piece.ts';
import { PIECE_PATHS } from '../pieces/inked-pieces.ts';
import { PIECES } from '../pieces/piece-looks.ts';
import type { Stage } from '../stage.ts';

/** Everything that stands on the ground throws a shadow, away from the light like the hills and trees. */
export function drawBuildingShadows(stage: Stage) {
  const { g, s, palette: P, lookOf: look, pieceScale: big, isOnScreen: on } = stage;
  g.fillStyle = '#000';
  g.globalAlpha = P.shade * 1.3;
  for (const b of s.structs) {
    if (on(b.x, b.y, 130)) {
      const k = look(b);
      const n = (PIECES[k].size || 1) * big(k);
      g.save();
      g.translate(b.x + 7, b.y + 10);
      g.scale(n, n);
      g.fill(PIECE_PATHS[k].body);
      g.restore();
    }
  }
  g.globalAlpha = 1;
}

/** The tower that somebody is putting up in a mission. */
export function drawRisingTower(stage: Stage) {
  const { g, s, palette: P, colourOf: C } = stage;
  const rising = Campaign.isMissionWar(s) && Campaign.site(s);
  if (rising) drawTowerInScaffolding(g, rising, C(rising.o), P);
}

/** Every building, as it lands, swells or is taken, with the crown on whichever its wearer has. */
export function drawBuildings(stage: Stage) {
  const {
    g,
    s,
    view,
    palette: P,
    colourOf: C,
    lookOf: look,
    pieceScale: big,
    isOnScreen: on,
    isMate: mate,
  } = stage;
  const { now } = view;
  for (const b of s.structs) {
    const old = ageOf(b, now);
    if (!on(b.x, b.y, 130)) continue;
    const f = effects.find((e) => e.id === b.id && e.k === 'take');
    const q = f && !view.calm ? 1 + 0.3 * Math.sin(Math.min(1, (now - f.t) / f.d) * Math.PI) : 1;
    const u = view.calm ? 1 : Math.min(1, old / 0.38);
    const v = beats.has(b.id) ? Math.sin(((now - beats.get(b.id)!) / 0.3) * Math.PI) * 0.07 : 0;
    if (mate(b.o)) {
      g.save();
      g.translate(b.x, b.y - (u < 1 ? 34 * (1 - u) ** 2 : 0));
      const m = (q + v) * (u < 1 ? 0.6 + 0.4 * overshoot(u) : 1);
      g.scale(m, m);
      const n = (PIECES[look(b)].size || 1) * big(look(b));
      g.scale(n, n);
      g.strokeStyle = C(view.me!);
      g.lineWidth = 6 + 11 / n;
      g.stroke(PIECE_PATHS[look(b)].body);
      g.restore();
    }
    drawPiece(
      g,
      look(b),
      b.x,
      b.y - (u < 1 ? 34 * (1 - u) ** 2 : 0),
      C(b.o),
      P,
      (q + v) * (u < 1 ? 0.6 + 0.4 * overshoot(u) : 1) * big(look(b)),
    );
    if (b.o >= 0 && b.o === s.crown) {
      drawCrown(g, b.x, b.y - RULES[b.k].r - (b.k === 'base' ? 13 : 10), b.k === 'base' ? 15 : 9, P);
    }
  }
}
