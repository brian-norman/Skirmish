// @ts-nocheck
// Is the ground sound on every map of some shapes: a way between everyone, room at every gate, and nobody in the water?
// The shapes are shared out over several test files, about as much work each, because Vitest runs files side by side. N=20 tries more maps of each kind.
import { expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';

const { SHAPES, CLIMATES } = Sim;
const N = +process.env.N || 6;
const hyp = (x, y) => Math.sqrt(x * x + y * y);
const kinds = [...Object.keys(CLIMATES), 'mixed'];

// chosen: which shapes, by their entry in SHAPES and their name
export function testShapes(chosen) {
  test.each(Object.keys(SHAPES).filter((name) => chosen(SHAPES[name], name)))(
    '%s: sound ground, and fair',
    (shape) => {
      let n = 0;
      let plain = 0;
      let posts = 0;
      let cut = 0;
      let tight = 0;
      let wet = 0;
      let far = 0;
      let land = 0;
      const t0 = Date.now();
      for (const climate of kinds) {
        for (let players = 2; players <= 8; players++) {
          for (let k = 0; k < N; k++) {
            const s = Sim.create({ players, seed: k * 977 + players * 31 + 5, shape, climate });
            const B = s.structs.filter((b) => b.k === 'base');
            n++;
            if (s.place[0] !== shape && !(shape === 'headlands' && players < 3)) plain++; // create() gives up on a map that cuts somebody off
            if (s.structs.length < players * 2 + 1) posts++;
            if (s.troops.some((t) => Sim.deep(s, t.x, t.y))) wet++;
            if (
              (s.coast.length || s.lakes.length) &&
              B.some((b) => Sim.shoreDist(s, b.x, b.y) < Sim.RULES.gate.radius + 24)
            ) {
              tight++;
            }
            for (const b of s.structs) {
              const c = Sim.quickest(s, B[0].x, B[0].y, b.x, b.y).cost;
              if (!(c < 1e9)) cut++;
            }
            // The way to the nearest rival should be about as long for everyone.
            const near = B.map((b) =>
              Math.min(...B.filter((q) => q !== b).map((q) => Sim.quickest(s, b.x, b.y, q.x, q.y).cost)),
            );
            far = Math.max(far, Math.max(...near) / Math.min(...near));
            land += s.lakes.length;
            if (s.structs.some((b) => s.structs.some((c) => c !== b && hyp(b.x - c.x, b.y - c.y) < 100))) {
              posts++;
            }
          }
        }
      }
      expect
        .soft(
          !plain && !posts && !cut && !tight && !wet,
          `${shape}: ${n} maps, ${plain} given up, ${posts} missing or crowded posts, ${cut} cut off, ${tight} gates too near the water, ${wet} with wet troops, ${(land / n).toFixed(1)} lakes each, ${((Date.now() - t0) / n).toFixed(1)} ms a map`,
        )
        .toBeTruthy();
      expect
        .soft(
          far,
          `${shape}: the longest way to a nearest rival is at most ${far.toFixed(2)} times the shortest`,
        )
        .toBeLessThan(2.2);
    },
  );
}
