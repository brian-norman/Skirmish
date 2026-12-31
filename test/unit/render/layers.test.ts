// What some layers get wrong (src/render/layers/): a war that is only watched, and reduced motion.
import { beforeAll, beforeEach, describe, expect, test, vi } from 'vitest';
import { effects } from '../../../src/render/effect-list.ts';
import { drawMateWalls } from '../../../src/render/layers/walls.ts';
import { emptyWar, teamWar } from '../sim/small-war.ts';
import { pretendStage } from './pretend-canvas.ts';

// These need the paths of the pieces, which only a page can make.
let drawEffects: typeof import('../../../src/render/layers/effects.ts').drawEffects;
let drawFallingCrates: typeof import('../../../src/render/layers/supplies.ts').drawFallingCrates;
beforeAll(async () => {
  vi.stubGlobal('Path2D', class {});
  ({ drawEffects } = await import('../../../src/render/layers/effects.ts'));
  ({ drawFallingCrates } = await import('../../../src/render/layers/supplies.ts'));
  return () => vi.unstubAllGlobals();
});

beforeEach(() => {
  effects.length = 0;
});

describe('walls', () => {
  // Known: it asks for the colour of `view.me` even when nobody plays
  test.fails('a war in teams can be watched by somebody who does not play', () => {
    expect(() => drawMateWalls(pretendStage(teamWar(0, 0, 1), { me: null }).stage)).not.toThrow();
  });
});

describe('effects', () => {
  const ring = (since: number) => effects.push({ k: 'build', x: 500, y: 400, o: 0, since, lasts: 0.5 });

  // Known: rings and falling crates do not ask for `view.calm`
  test.fails('a ring does not grow with reduced motion', () => {
    ring(100);
    const radiusAt = (now: number) => {
      const { stage, called } = pretendStage(emptyWar(), { calm: true, now });
      drawEffects(stage);
      return called('arc')[0].args[2];
    };

    expect(radiusAt(100.3)).toBe(radiusAt(100.1));
  });

  test.fails('a crate does not glide down with reduced motion', () => {
    const heightAt = (landsIn: number) => {
      const drop = { id: 1, k: 'rush', x: 500, y: 400, at: landsIn, capBy: -1, cap: 0 } as const;
      const { stage, called } = pretendStage({ ...emptyWar(), t: 0, drops: [drop] }, { calm: true });
      drawFallingCrates(stage);
      return called('roundRect')[0].args[1];
    };

    expect(heightAt(1)).toBe(heightAt(2));
  });
});
