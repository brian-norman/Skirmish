// What gives light at night, and the numbers that tell when a tile has to be lit again.
import { describe, expect, test } from 'vitest';
import { lightsOf } from '../../../../src/render/ground/lights.ts';
import { TILE_SIZE } from '../../../../src/render/ground/tile-size.ts';
import type { Drop, State, StructKind } from '../../../../src/sim.ts';
import { addStruct, ringOf, RULES } from '../../../../src/sim.ts';
import { emptyWar } from '../../sim/small-war.ts';

const NOBODY = -1;

function warWith(kind: StructKind, owner: number, x = 300, y = 300) {
  const war = emptyWar();
  addStruct(war, kind, owner, x, y);
  return war;
}

function putCrate(war: State, x: number, y: number): Drop {
  const crate: Drop = { id: 99, k: 'reinforce', x, y, at: 0, capBy: NOBODY, cap: 0 };
  war.drops.push(crate);
  return crate;
}

describe('what gives light', () => {
  test('nothing on an empty map', () => {
    expect(lightsOf(emptyWar()).all).toEqual([]);
  });

  test('a building that somebody owns', () => {
    const { all } = lightsOf(warWith('barracks', 0));

    expect(all).toEqual([[300, 300, RULES.barracks.attackRadius + 50, 0]]);
  });

  test('not one that nobody owns', () => {
    expect(lightsOf(warWith('barracks', NOBODY)).all).toEqual([]);
  });

  test('a castle, whose reach is told apart from its lamp by its owner', () => {
    const { all } = lightsOf(warWith('castle', 1));

    expect(all).toEqual([
      [300, 300, RULES.castle.attackRadius + 50, 0],
      [300, 300, RULES.castle.aura, 3],
    ]);
  });

  test("a grey castle's reach, which is no lamp", () => {
    const { all } = lightsOf(warWith('castle', NOBODY));

    expect(all).toEqual([[300, 300, RULES.castle.aura, 1]]);
  });

  test('a crate once it has landed', () => {
    const war = emptyWar();
    const crate = putCrate(war, 300, 300);
    crate.at = 10;

    war.t = 9.9;
    const before = lightsOf(war).all;
    war.t = 10;
    const after = lightsOf(war).all;

    expect(before).toEqual([]);
    expect(after).toEqual([[300, 300, ringOf(crate) * 1.15, 0]]);
  });
});

describe('the seal', () => {
  test('is the same for as long as nothing changes', () => {
    expect(lightsOf(warWith('castle', 0)).seal).toBe(lightsOf(warWith('castle', 0)).seal);
  });

  test.each<[change: string, other: State]>([
    ['another owner of a castle', warWith('castle', 1)],
    ['another place', warWith('castle', 0, 301)],
    ['another building', warWith('barracks', 0)],
    ['nothing there', emptyWar()],
  ])('changes with %s', (_, other) => {
    expect(lightsOf(other).seal).not.toBe(lightsOf(warWith('castle', 0)).seal);
  });

  test('changes only now and then while a wagon moves', () => {
    const war = emptyWar();
    const wagon = putCrate(war, 300, 300);
    const seals = new Set<number>();

    for (let i = 0; i < 60; i++) {
      wagon.x = 300 + i;
      seals.add(lightsOf(war).seal);
    }

    expect(seals.size).toBeGreaterThan(8);
    expect(seals.size).toBeLessThan(13);
  });
});

describe('the light on one tile', () => {
  const unlit = lightsOf(emptyWar()).near(0, 0, 1);
  const radius = RULES.barracks.attackRadius + 50;

  test('is only that which reaches it', () => {
    const lights = lightsOf(warWith('barracks', 0, 100, 100));

    expect(lights.near(0, 0, 1)).toBe(lights.seal);
    expect(lights.near(3, 0, 1)).toBe(unlit);
    expect(lights.near(0, 3, 1)).toBe(unlit);
  });

  test('begins where the light just reaches over the edge', () => {
    const justOver = lightsOf(warWith('barracks', 0, TILE_SIZE - radius + 1, 100));
    const justShort = lightsOf(warWith('barracks', 0, TILE_SIZE - radius - 1, 100));

    expect(justOver.near(1, 0, 1)).not.toBe(unlit);
    expect(justShort.near(1, 0, 1)).toBe(unlit);
  });

  test('covers more of the map from far off', () => {
    const lights = lightsOf(warWith('barracks', 0, 600, 600));

    expect(lights.near(0, 0, 1)).toBe(unlit);
    expect(lights.near(0, 0, 0.25)).toBe(lights.seal);
  });

  test('stays the same when something far off changes', () => {
    const war = warWith('barracks', 0, 100, 100);
    const before = lightsOf(war);
    addStruct(war, 'barracks', 1, 900, 700);
    const after = lightsOf(war);

    expect(after.seal).not.toBe(before.seal);
    expect(after.near(0, 0, 1)).toBe(before.near(0, 0, 1));
  });
});
