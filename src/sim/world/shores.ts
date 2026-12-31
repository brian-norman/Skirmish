// Shores drawn as a line: a lake, and a coast with bays.
import { rnd } from '../chance.ts';
import { cos, lengthOf, sin, TAU } from '../exact-math.ts';
import { inside, segDist } from '../geometry.ts';
import { RULES } from '../rules.ts';
import type { Outline, Shape, State } from '../types.ts';

/** The outline of a lake with a wobbly shore, at most 1 + 2 * wild times r across. */
export function lakeOutline(s: State, x: number, y: number, r: number, wild: number) {
  const a = rnd(s) * TAU;
  const b = rnd(s) * TAU;
  const long = 1 - rnd(s) * 0.22;
  const turn = rnd(s) * TAU;
  const c = cos(turn);
  const q = sin(turn);
  const n = Math.max(18, Math.round(r / 8));
  const out: Outline = [];
  for (let i = 0; i < n; i++) {
    const t = (i * TAU) / n;
    const k = r * (1 + wild * (cos(2 * t + a) + cos(3 * t + b)));
    const u = cos(t) * k;
    const v = sin(t) * k * long;
    out.push([Math.round(x + u * c - v * q), Math.round(y + u * q + v * c)]);
  }
  return out;
}

/**
 * Gives the map a coast: something between a circle and a rectangle, with a wobble, and bays biting in halfway between bases.
 * Only for a shape with a `coast`.
 */
export function makeCoast(s: State, a0: number, F: Shape) {
  const n = s.players.length;
  const N = 120;
  const bases = s.structs;
  const gap = (i: number) => a0 + ((i + 0.5) * TAU) / n;
  const first = Math.floor(rnd(s) * n);
  const bays: [at: number, deep: number][] = [];
  if (F.bays) {
    for (let i = 0; i < Math.min(n, F.bays); i++) {
      bays.push([
        gap(F.bays === 2 ? first + i * Math.floor(n / 2) : first + i),
        F.bays > 2 ? 0.34 + rnd(s) * 0.06 : F.bays === 2 ? 0.44 + rnd(s) * 0.12 : 0.55 + rnd(s) * 0.15,
      ]);
    }
  }
  const wide = Math.min(0.8, ((0.46 * TAU) / n) * (F.bays === 1 ? 1.15 : 1));
  const p = [0, 1, 2].map(() => rnd(s) * TAU);
  const v: Outline = [];
  for (let i = 0; i < N; i++) {
    const a = (i * TAU) / N;
    const c = cos(a);
    const q = sin(a);
    const box = 1 / Math.sqrt(Math.sqrt(c * c * c * c + q * q * q * q));
    let r = 1 + (box - 1) * F.coast! + 0.035 * (cos(2 * a + p[0]) + cos(3 * a + p[1]) + cos(5 * a + p[2]));
    for (const [at, deep] of bays) {
      let d = a - at;
      d -= TAU * Math.round(d / TAU);
      d /= wide;
      if (d * d < 1) r *= 1 - deep * (1 - d * d) * (1 - d * d);
    }
    let x = s.w / 2 + c * r * (s.w / 2 - 20);
    let y = s.h / 2 + q * r * (s.h / 2 - 20);
    for (const b of bases) {
      const dx = x - b.x;
      const dy = y - b.y;
      const l = lengthOf(dx, dy);
      const R = RULES.gate.radius + 62;
      if (l < R) {
        x = b.x + (dx / l) * R;
        y = b.y + (dy / l) * R;
      }
    } // room to walk round every gate
    v.push([
      Math.round(Math.max(10, Math.min(s.w - 10, x))),
      Math.round(Math.max(10, Math.min(s.h - 10, y))),
    ]);
  }
  // Straight shores between two corners can still cut close: move both corners out until they do not.
  for (let k = 0; k < 6; k++) {
    for (let i = 0; i < N; i++) {
      for (const b of bases) {
        const p = v[i];
        const q = v[(i + 1) % N];
        const d = segDist(b.x, b.y, ...p, ...q);
        if (d < RULES.gate.radius + 44) {
          for (const c of [p, q]) {
            const l = lengthOf(c[0] - b.x, c[1] - b.y);
            for (const j of [0, 1]) {
              c[j] = Math.max(
                10,
                Math.min((j ? s.h : s.w) - 10, Math.round(c[j] + ((c[j] - (j ? b.y : b.x)) / l) * 9)),
              );
            }
          }
        }
      }
    }
  }
  if (bases.every((b) => inside(v, b.x, b.y))) s.coast = v;
}
