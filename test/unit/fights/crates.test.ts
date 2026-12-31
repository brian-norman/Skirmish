// Every kind of crate does its job, for whoever may open it.
import './other-rules.ts';
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { CrateKind } from '../../../src/sim.ts';
import {
  addCopies,
  addLandedDrop,
  baseOf,
  inRows,
  keepOnlyBases,
  levelWar,
  middleOf,
  ofKind,
  run,
  savedAndLoaded,
  SECOND,
  stopTraining,
  troopsOf,
} from '../../support/staged-war.ts';

const WE = 0;
const RIVAL = 1;

describe('a crate held by all of our troops', () => {
  /** They open it. Returns what was told of that, and how many troops it has brought us. */
  function openCrate(kind: CrateKind) {
    const s = levelWar({ players: 3, seed: 5 });
    s.walls = [];
    keepOnlyBases(s);
    const [x, y] = middleOf(s);
    addLandedDrop(s, kind, [x, y]);
    const ours = troopsOf(s, WE);
    for (const [i, place] of inRows(ours.length, [x, y], 4, 12).entries()) {
      [ours[i].x, ours[i].y] = place;
      [ours[i].tx, ours[i].ty] = place;
    }
    const before = Sim.troopCount(s, WE);

    const [opened] = ofKind(run(s, Sim.RULES.supply.open + 0.3), 'open');

    expect(opened.o).toBe(WE);
    expect(s.drops).toEqual([]);
    return { s, opened, gained: Sim.troopCount(s, WE) - before };
  }

  test('brings at least ten reinforcements', () => {
    expect(openCrate('reinforce').gained).toBeGreaterThanOrEqual(10);
  });

  test('brings rivals who change sides', () => {
    const { opened, gained } = openCrate('turncoat');

    expect(opened.n).toBeGreaterThan(3);
    expect(gained).toBeGreaterThanOrEqual(opened.n);
  });

  test('gives double time', () => {
    const { s } = openCrate('rush');

    expect(s.players[WE].rush).toBeGreaterThan(s.t);
  });

  test('gives an airstrike, which can be used once and lands', () => {
    const { s } = openCrate('strike');
    const { x, y } = baseOf(s, RIVAL);
    const before = Sim.troopCount(s, RIVAL);
    expect(s.players[WE].inv.strike).toBe(1);

    expect(Sim.apply(s, WE, ['put', 'strike', x, y])).toBeTruthy();
    expect(Sim.apply(s, WE, ['put', 'strike', x, y])).toBeNull();
    run(s, 2.5);

    expect(Sim.troopCount(s, RIVAL)).toBeLessThan(before - 2);
  });
});

describe('how long one troop takes', () => {
  /** In seconds, or null when it is still shut after 80. */
  function secondsToOpen({ opener = WE, isQuick = false, hoardOf }: Scene) {
    const s = levelWar({ players: 2, seed: 7 });
    const [model] = s.troops;
    s.walls = [];
    s.troops = [];
    stopTraining(s);
    addCopies(s, model, opener, [middleOf(s)], { moving: false });
    if (isQuick) s.players[opener].quick = true;
    addLandedDrop(s, 'strike', middleOf(s), hoardOf === undefined ? {} : { own: hoardOf });
    let steps = 0;
    run(s, 80, () => {
      steps++;
      return s.drops.length === 0;
    });
    return s.drops.length === 0 ? steps / SECOND : null;
  }
  interface Scene {
    opener?: number;
    isQuick?: boolean;
    /** Whose hoard the crate is part of. */
    hoardOf?: number;
  }

  test('with quick fingers it is half as long', () => {
    const slow = secondsToOpen({})!;
    const quick = secondsToOpen({ isQuick: true })!;

    expect(quick).toBeGreaterThan(3);
    expect(Math.abs(slow / quick - 2)).toBeLessThan(0.1);
  });

  // Nor does it rot away.
  test('a hoard stays shut for its owner, and stays', () => {
    expect(secondsToOpen({ opener: RIVAL, hoardOf: RIVAL })).toBeNull();
  });

  test('a hoard opens for a rival like any crate, once nobody guards it', () => {
    const usual = secondsToOpen({})!;

    expect(Math.abs(secondsToOpen({ hoardOf: RIVAL })! - usual)).toBeLessThan(0.1);
  });
});

test('a war that was saved before there were crates carries on, and gets some', () => {
  const saved: Sim.SavedState = savedAndLoaded(Sim.create({ players: 4, seed: 3 }));
  for (const name of ['drops', 'bombs', 'nextDrop', 'crates'] as const) delete saved[name];
  for (const player of saved.players) {
    delete player.inv.strike;
    delete player.rush;
  }
  for (const troop of saved.troops) delete troop.run;

  const s = Sim.fit(saved);
  const happened = run(s, 50);

  expect(ofKind(happened, 'drop').length).toBeGreaterThan(0);
  expect(s.troops.length).toBeGreaterThan(0);
  expect(s.troops.filter((troop) => !Number.isFinite(troop.x + troop.y))).toEqual([]);
});
