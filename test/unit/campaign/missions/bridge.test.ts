// Before dawn: take both ends of the bridge from the Mason, and watch what it was for.
import { describe, expect, test } from 'vitest';
import { bridgeMission } from '../../../../src/campaign/missions/bridge.ts';
import type { Point } from '../../../../src/sim/types.ts';
import {
  FOE,
  FOURTH as DUCHESS,
  ME,
  THIRD as MAJOR,
  begin,
  countHeadedFor,
  hand,
  linesOf,
  placesOf,
  runScript,
  setClock,
  troopCount,
} from './staging.ts';

const NEAR_END: Point = [700, 525];
const FAR_END: Point = [1015, 525];

test('the Mason has both ends, and the player has the Major and the Duchess for friends', () => {
  const s = begin(bridgeMission);

  expect(placesOf(s, 'barracks', FOE)).toEqual([NEAR_END]);
  expect(placesOf(s, 'castle', FOE)).toEqual([FAR_END]);
  expect(s.players.map((player) => player.team)).toEqual([ME, FOE, ME, ME]);
  expect(placesOf(s, 'base', MAJOR)).toHaveLength(1);
  expect(troopCount(s, DUCHESS), 'hers are among the player’s').toBe(0);
  expect(bridgeMission.goal(s)).toMatchObject({ text: 'Take both ends of the bridge: 0 of 2', k: 0 });
  expect(bridgeMission.marks(s)).toEqual([
    { at: NEAR_END, r: 42 },
    { at: FAR_END, r: 42 },
  ]);
});

test('one end is half of it, and the Mason minds', () => {
  const s = begin(bridgeMission);
  hand(s, ME, [NEAR_END]);

  runScript(bridgeMission, s);

  expect(bridgeMission.goal(s)).toMatchObject({ text: 'Take both ends of the bridge: 1 of 2', k: 0.5 });
  expect(bridgeMission.marks(s)).toEqual([{ at: FAR_END, r: 42 }]);
  expect(linesOf(s)).toContain('Mason: “Half a bridge is a pier.”');
});

test('the Major sets out at noon, on the first day for the wrong wood', () => {
  const s = begin(bridgeMission);
  setClock(s, 0, 9);
  runScript(bridgeMission, s);
  const band = s.mission.pals![MAJOR].band;
  expect(band).toHaveLength(9);

  setClock(s, 0, 12);
  runScript(bridgeMission, s);

  expect(countHeadedFor(s, band, [620, 760])).toBe(9);
});

test('it is lost on Sunday, when the bridge comes down', () => {
  const s = begin(bridgeMission);
  setClock(s, 6);

  runScript(bridgeMission, s);

  expect(s.over).toBe(FOE);
  expect(s.bridges).toHaveLength(1);
});

describe('with both ends taken', () => {
  /** The last scene, so many seconds after both ends were taken. */
  function sceneAfter(seconds: number) {
    const s = begin(bridgeMission);
    s.t = 100;
    hand(s, ME, [NEAR_END, FAR_END]);
    runScript(bridgeMission, s);
    s.t += seconds;
    runScript(bridgeMission, s);
    return s;
  }

  test('it is quiet at first, and the war goes on', () => {
    const s = sceneAfter(1);

    expect(s.over).toBeNull();
    expect(linesOf(s)).toEqual(['Duchess: “Both ends! Oh, well done, dear!”']);
    expect(bridgeMission.goal(s)).toMatchObject({ k: 1, foeText: 'It is very quiet' });
    expect(bridgeMission.marks(s)).toEqual([]);
  });

  test('her army comes over the bridge, and the Major is hers', () => {
    const s = sceneAfter(7);

    expect(s.players.map((player) => player.team)).toEqual([ME, FOE, DUCHESS, DUCHESS]);
    expect(troopCount(s, DUCHESS)).toBe(80);
    expect(s.ev).toContainEqual(expect.objectContaining({ k: 'betray', o: DUCHESS }));
    expect(s.mission.tune).toBe('duchess');
    expect(bridgeMission.goal(s).foeText).toBe('The Duchess is crossing');
  });

  test('she takes back the twelve she lent', () => {
    const before = troopCount(sceneAfter(7), ME);
    const s = sceneAfter(11);

    expect(before - troopCount(s, ME)).toBe(12);
    expect(s.ev.filter((event) => event.k === 'turn')).toHaveLength(12);
  });

  test('it ends as won', () => {
    expect(sceneAfter(23).over).toBe(ME);
  });
});
