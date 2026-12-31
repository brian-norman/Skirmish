// Finding room for hills, forests and lakes, alike for every seat.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin, TAU } from '../exact-math.ts';
import { inAnyCircle } from '../geometry.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { riverDist } from '../ground/river.ts';
import { RULES } from '../rules.ts';
import type { Circle, Growth, State } from '../types.ts';
import { placeForm } from './forms.ts';

/** Is there room for a forest, hill or lake of radius `r` here? Lakes keep far enough from everything to leave a way round. */
function hasRoom(s: State, u: number, v: number, r: number, lake: boolean, hill: boolean) {
  const pad = lake ? 74 : 18;
  return (
    u > r + pad &&
    v > r + pad &&
    u < s.w - r - pad &&
    v < s.h - r - pad &&
    (!s.river.length || riverDist(s, u, v) > r + RULES.river.width / 2 + (lake ? 30 : 8)) &&
    !s.bridges.some((b) => lengthOf(b[0] - u, b[1] - v) < r + 80) &&
    (!shoresOf(s).length || (!deep(s, u, v) && shoreDist(s, u, v) > r + (lake ? 74 : 12))) &&
    s.structs.every(
      (b) =>
        lengthOf(b.x - u, b.y - v) >
        r +
          (b.k === 'base' ? RULES.gate.radius + (lake ? 74 : 34) : lake ? 80 : hill ? 0 : RULES[b.k].r + 18),
    ) &&
    !inAnyCircle(s.woods, u, v, r + 22) &&
    !inAnyCircle(s.hills, u, v, r + 22)
  );
}

/**
 * One forest, hill or lake for each player, all in the same place as seen from their base, so no seat is favoured.
 * Water may be in the way of some: take the layout that fits most of them. Returns the circles, and leaves the map as it is.
 */
export function growForEveryone(s: State, a0: number, kind: 'wood' | 'hill' | 'lake', shape: Growth) {
  const n = s.players.length;
  const cx = s.w / 2;
  const cy = s.h / 2;
  let best: Circle[][] = [];
  for (let tries = 0; tries < 40 && best.length < n; tries++) {
    const turn = rnd(s);
    const far = 0.13 + rnd(s) * 0.3;
    const form = shape(s, tries);
    const fits: Circle[][] = [];
    for (let i = 0; i < n; i++) {
      const a = a0 + ((i + turn) * TAU) / n;
      const bits = placeForm(
        form,
        cx + cos(a) * s.w * far,
        cy + sin(a) * s.h * far,
        cos((i * TAU) / n),
        sin((i * TAU) / n),
      );
      if (
        bits.every(
          ([u, v, r]) =>
            hasRoom(s, u, v, r, kind === 'lake', kind === 'hill') &&
            !fits.some((f) => inAnyCircle(f, u, v, r + (kind === 'lake' ? 74 : 22))),
        )
      ) {
        fits.push(bits);
      }
    }
    if (fits.length > best.length) best = fits;
  }
  return best.flat();
}

/**
 * Something for one region: between two bases, halfway enough to belong to neither, or on somebody's own continent. Returns its circles, none when
 * there is no room, and leaves the map as it is.
 */
export function growInRegion(s: State, a0: number, i: number, kind: 'wood' | 'hill' | 'lake', shape: Growth) {
  const n = s.players.length;
  for (let tries = 0; tries < 40; tries++) {
    const a = a0 + ((i + (rnd(s) - 0.5) * (i % 1 ? 0.5 : 0.95)) * TAU) / n;
    const far = 0.17 + rnd(s) * 0.29;
    const form = shape(s, tries);
    const bits = placeForm(form, s.w / 2 + cos(a) * s.w * far, s.h / 2 + sin(a) * s.h * far, 1, 0);
    if (bits.every(([u, v, r]) => hasRoom(s, u, v, r, kind === 'lake', kind === 'hill'))) return bits;
  }
  return [];
}
