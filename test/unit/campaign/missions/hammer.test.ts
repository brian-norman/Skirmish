// The big hammer: walls that only fall to whoever has the siege crate, which comes at every dawn.
import { describe, expect, test } from 'vitest';
import type { Drop, MissionWar, Point } from '../../../../src/sim/types.ts';
import { hammerMission } from '../../../../src/campaign/missions/hammer.ts';
import { buildingAt, crowd, DAY, FOE, handOver, heard, marchingTo, ME, setClock, STEP } from './by-hand.ts';

const GATEHOUSES: Point[] = [
  [1180, 575],
  [1180, 245],
  [1180, 905],
];
const BEES = 2;
const MAJOR = 3;
const PLAYER_BASE: Point = [240, 640];

const begin = () => hammerMission.build(0, 1, 1);

function dropHammer(s: MissionWar, at: number) {
  const crate: Drop = { id: s.next++, k: 'siege', x: 900, y: 600, at, capBy: -1, cap: 0 };
  s.drops.push(crate);
}

/** The hammer is this player's for the next day. */
const giveHammer = (s: MissionWar, owner: number) => {
  s.players[owner].siege = s.t + DAY;
};

test('three walled gatehouses are hers, and the first hammer comes at the first dawn', () => {
  const s = begin();

  expect(GATEHOUSES.map((place) => buildingAt(s, place).o)).toEqual([FOE, FOE, FOE]);
  expect(s).toMatchObject({ scripted: false, final: 0, siegeAt: DAY });
  expect(s.players[ME].inv).toMatchObject({ castle: 1, barracks: 2 });
  expect(hammerMission.goal(s)).toMatchObject({ text: 'Free the Mason: 0 of 3 gatehouses', foe: 0 });
  expect(hammerMission.marks(s).filter((mark) => mark.r)).toHaveLength(3);
});

describe('the hammer', () => {
  test('everyone sets off for it seven seconds before it lands', () => {
    const s = begin();
    dropHammer(s, 20);
    s.t = 13;
    hammerMission.step(s, STEP, 1);
    expect(marchingTo(s, FOE, [900, 600])).toHaveLength(0);

    s.t = 13.1;
    hammerMission.step(s, STEP, 1);

    expect(marchingTo(s, FOE, [900, 600])).toHaveLength(14);
    expect(marchingTo(s, BEES, [900, 600])).toHaveLength(6);
    expect(marchingTo(s, MAJOR, [900, 600])).toHaveLength(6);
  });

  test('a friend who gets it lends it to the player', () => {
    const s = begin();
    setClock(s, 1);
    giveHammer(s, BEES);

    hammerMission.step(s, STEP, 1);

    expect(s.players[ME].siege).toBe(s.players[BEES].siege);
    expect(hammerMission.goal(s).text).toBe('Break in, now! 0 of 3 gatehouses');
    expect(heard(s)).toContain('Mason: “Use both hands!”');
  });

  test('when the Duchess has it she marches on the player, once for each hammer', () => {
    const s = begin();
    setClock(s, 1);
    giveHammer(s, FOE);

    hammerMission.step(s, STEP, 1);
    hammerMission.step(s, STEP, 1);

    // Eleven fresh ones, and the six who are idle at her barracks in the west
    expect(marchingTo(s, FOE, PLAYER_BASE)).toHaveLength(11 + 6);
    expect(heard(s)).toContain('The Duchess is coming with the hammer');
  });
});

describe('friends at nine', () => {
  test('gather for her other barracks', () => {
    const s = begin();
    setClock(s, 1, 9);

    hammerMission.step(s, STEP, 1);

    expect(s.mission.pals?.[BEES].off).toEqual([950, 575, 950, 575]);
  });

  test('gather for a gatehouse if the player is there with the hammer', () => {
    const s = begin();
    setClock(s, 1, 9);
    giveHammer(s, ME);
    handOver(s, ME, [[950, 575]]);
    crowd(s, ME, 9, [1100, 245]);

    hammerMission.step(s, STEP, 1);

    expect(s.mission.pals?.[BEES].off).toEqual([1180, 245, 1180, 245]);
  });
});

describe('the end', () => {
  test('two gatehouses are not enough, three are', () => {
    const s = begin();
    handOver(s, ME, GATEHOUSES.slice(0, 2));
    hammerMission.step(s, STEP, 1);
    expect(s.over).toBeNull();
    expect(hammerMission.goal(s).text).toBe('Free the Mason: 2 of 3 gatehouses');

    handOver(s, BEES, GATEHOUSES.slice(2));
    hammerMission.step(s, STEP, 1);

    expect(s.over).toBe(ME);
  });

  test('on the second Monday the key is gone', () => {
    const s = begin();
    setClock(s, 7);

    hammerMission.step(s, STEP, 1);

    expect(s.over).toBe(FOE);
    expect(s.mission.why).toMatch('Monday');
  });
});
