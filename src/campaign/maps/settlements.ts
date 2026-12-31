// Putting troops, walls and buildings on a map.
import * as Sim from '../../sim.ts';
import { cos, RULES, sin } from '../../sim.ts';
import type { PlayerId, Point, Segment, State } from '../../sim/types.ts';
import { TAU } from '../geometry.ts';

export const crowd = (s: State, o: PlayerId, n: number, x: number, y: number) => {
  for (let i = 0; i < n; i++) {
    const r = 14 + Math.sqrt(i) * 11;
    const a = i * 2.39996;
    Sim.addTroop(
      s,
      o,
      Math.max(12, Math.min(s.w - 12, x + cos(a) * r)),
      Math.max(12, Math.min(s.h - 12, y + sin(a) * r)),
    );
  }
};

// Wall pieces along part of a circle. Angles in degrees: 0 is east, 90 is south.
export function arc(cx: number, cy: number, r: number, from: number, to: number): Segment[] {
  const n = Math.round((((to - from) / 360) * TAU * r) / 39);
  const at = (i: number): Point => {
    const a = ((from + ((to - from) * i) / n) * TAU) / 360;
    return [cx + cos(a) * r, cy + sin(a) * r];
  };
  return Array.from({ length: n }, (_, i) => {
    const [x1, y1] = at(i);
    const [x2, y2] = at(i + 1);
    return { x1, y1, x2, y2 };
  });
}

export const wall = (s: State, o: PlayerId, segs: Segment[]) => {
  for (const w of segs) Sim.addWall(s, o, w.x1, w.y1, w.x2, w.y2);
};

export const base = (s: State, o: PlayerId, x: number, y: number, n: number) => {
  Sim.addStruct(s, 'base', o, x, y);
  wall(s, o, arc(x, y, RULES.gate.radius, 0, 360));
  crowd(s, o, n, x, y);
};

export const posts = (s: State, o: PlayerId, spots: Point[], n = 0) => {
  for (const [x, y] of spots) {
    Sim.addStruct(s, 'barracks', o, x, y);
    crowd(s, o, n, x, y);
  }
};
