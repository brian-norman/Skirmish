// The lands built of parts: does the field have land where things are to stand?
import { describe, expect, test } from 'vitest';
import { addStruct } from '../../../../src/sim/things.ts';
import type { LandName } from '../../../../src/sim/types.ts';
import { blank } from '../../../../src/sim/world/blank.ts';
import { pointTowards } from '../../../../src/sim/world/fields.ts';
import { LANDS } from '../../../../src/sim/world/lands.ts';

const RING_TURN = 0.5;
const PLAYERS = [2, 3, 4, 5, 6, 7, 8];
const SEEDS = [1, 2, 3, 4, 5];

function layOut(name: LandName, players: number, seed: number) {
  const s = blank({ players, w: 2400, h: 1900, seed });
  for (let id = 0; id < players; id++) {
    const angle = RING_TURN + (id * 2 * Math.PI) / players;
    addStruct(s, 'base', id, 1200 + Math.cos(angle) * 995, 950 + Math.sin(angle) * 745);
  }
  return { s, land: LANDS[name](s, RING_TURN) };
}

describe.each(Object.keys(LANDS) as LandName[])('%s', (name) => {
  test.each(PLAYERS)('the middle, posts and castles of %i players are on land', (players) => {
    for (const seed of SEEDS) {
      const { s, land } = layOut(name, players, seed);

      const castles = (land.castles ?? []).map((angle) => pointTowards(s)(angle, 0.3));
      const posts = Object.values(land.posts ?? []); // leaves out the holes in the list

      expect(land.field(s.w / 2, s.h / 2), 'the middle').toBeGreaterThan(0);
      for (const [x, y] of [...castles, ...posts]) expect(land.field(x, y)).toBeGreaterThan(0);
    }
  });
});

describe('continents', () => {
  test.each([
    { players: 2, counts: [2] },
    { players: 3, counts: [3] },
    { players: 4, counts: [2] },
    { players: 5, counts: [2] },
    { players: 6, counts: [2, 3] },
    { players: 7, counts: [3] },
    { players: 8, counts: [2, 4] },
  ])('$players players share $counts of them, neighbours together', ({ players, counts }) => {
    const seen = new Set<number>();
    for (let seed = 1; seed <= 20; seed++) {
      const { land } = layOut('continents', players, seed);

      const continents = Array.from({ length: players }, (_, seat) => land.group!(seat));

      expect(continents).toEqual(continents.toSorted((a, b) => a - b));
      expect(new Set(continents).size).toBe(land.castles!.length);
      seen.add(land.castles!.length);
    }
    expect([...seen].toSorted((a, b) => a - b)).toEqual(counts);
  });

  test('there is a land bridge with a post for each of them', () => {
    const { land } = layOut('continents', 4, 1);

    expect(Object.keys(land.posts!)).toEqual(['1', '3']);
  });
});

test('the archipelago has a post between each two neighbours', () => {
  for (const players of PLAYERS) expect(layOut('isles', players, 1).land.posts).toHaveLength(players);
});
