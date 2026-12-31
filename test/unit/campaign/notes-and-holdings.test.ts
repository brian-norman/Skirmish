// What a mission writes down, whose building is whose, how it ends, and the names over buildings.
import { describe, expect, test, vi } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import { costumesAt, nameTags } from '../../../src/campaign/costumes.ts';
import { endMission } from '../../../src/campaign/ending.ts';
import { baseOf, ownsBuildingAt, troopsNear, weOwnBuildingAt } from '../../../src/campaign/holdings.ts';
import { notesOf, once } from '../../../src/campaign/notes.ts';
import { DAY } from '../../../src/campaign/time.ts';
import type { Spot } from '../../../src/campaign.ts';
import { addRow, eventsOf, smallMission } from './small-mission.ts';

describe('once', () => {
  test('does something the first time only, and remembers it by its key', () => {
    const s = smallMission();
    const happen = vi.fn<() => void>();

    once(s, 'cake', happen);
    once(s, 'cake', happen);

    expect(happen).toHaveBeenCalledTimes(1);
    expect(s.mission.said).toEqual(['cake']);
  });

  test('another key is another thing, also after saving and loading', () => {
    const s = smallMission();
    const happen = vi.fn<() => void>();
    once(s, 'cake', happen);

    const loaded = JSON.parse(JSON.stringify(s)) as typeof s;
    once(loaded, 'cake', happen);
    once(loaded, 'stair', happen);

    expect(happen).toHaveBeenCalledTimes(2);
  });
});

describe('notesOf', () => {
  test("the foe's are on the mission itself", () => {
    const s = smallMission();

    expect(notesOf(s, 1)).toBe(s.mission);
  });

  test('everyone else has some of their own, the same every time', () => {
    const s = smallMission(['magpie', 'mason', 'bees']);

    notesOf(s, 2).muster = 4;

    expect(notesOf(s, 2)).toEqual({ muster: 4 });
    expect(notesOf(s, 3)).toEqual({});
    expect(s.mission.pals).toEqual({ 2: { muster: 4 }, 3: {} });
  });
});

describe('holdings', () => {
  const HOUSE: Spot = [500, 500];

  test('troopsNear counts one side within a circle, its edge left out', () => {
    const s = smallMission();
    addRow(s, 0, 3, 500, 500); // at 500, 501 and 502
    addRow(s, 1, 5, 500, 500);

    expect(troopsNear(s, 0, 500, 500, 2)).toBe(2);
    expect(troopsNear(s, 1, 500, 500, 50)).toBe(5);
  });

  test('baseOf is the foe unless somebody is named, and nothing once it has fallen', () => {
    const s = smallMission();
    Sim.addStruct(s, 'barracks', 1, 300, 300);
    const ours = Sim.addStruct(s, 'base', 0, 500, 500);
    const theirs = Sim.addStruct(s, 'base', 1, 900, 900);

    expect(baseOf(s)).toBe(theirs);
    expect(baseOf(s, 0)).toBe(ours);

    theirs.o = 0;
    expect(baseOf(s)).toBeUndefined();
  });

  test("a friend's building counts as ours, but not as the player's", () => {
    const s = smallMission(['duchess', 'magpie']);
    s.teams = true;
    s.players[2].team = 0;
    Sim.addStruct(s, 'barracks', 2, ...([500, 500] as const));

    expect(weOwnBuildingAt(s, HOUSE)).toBe(true);
    expect(ownsBuildingAt(s, 0, HOUSE)).toBe(false);
    expect(ownsBuildingAt(s, 2, HOUSE)).toBe(true);
    expect(weOwnBuildingAt(s, [500, 501])).toBe(false);
  });
});

describe('costumesAt', () => {
  const look = costumesAt(['hive', [[500, 500]]], ['tent', [[700, 500, 45]]]);

  test.each([
    { x: 500, y: 500, costume: 'hive' },
    { x: 700, y: 500, costume: 'tent' },
    { x: 700, y: 501, costume: undefined },
  ])('what stands at ($x, $y) wears $costume', ({ x, y, costume }) => {
    const s = smallMission();

    expect(look(s, Sim.addStruct(s, 'barracks', 1, x, y))).toBe(costume);
  });
});

describe('nameTags', () => {
  const spots: Spot[] = [
    [500, 500],
    [900, 500],
  ];

  test('stand over every spot that is not ours yet', () => {
    const s = smallMission();
    Sim.addStruct(s, 'barracks', 0, 500, 500);

    expect(nameTags(s, spots, 'Hive')).toEqual([{ at: [900, 500], tag: 'Hive', roof: 32 }]);
  });

  test('go by what the mission calls ours, if it says', () => {
    const s = smallMission();

    const tags = nameTags(s, spots, 'Hive', 40, ([x]) => x === 900);

    expect(tags).toEqual([{ at: [500, 500], tag: 'Hive', roof: 40 }]);
  });

  test('are gone after the first day', () => {
    const s = smallMission();
    s.t = DAY;

    expect(nameTags(s, spots, 'Hive')).toEqual([]);
  });
});

describe('endMission', () => {
  test.each([
    { won: true, winner: 0 },
    { won: false, winner: 1 },
  ])('won $won: the war is over, and $winner has it', ({ won, winner }) => {
    const s = smallMission();

    endMission(s, won, 'Because.');

    expect(s.over).toBe(winner);
    expect(s.mission.why).toBe('Because.');
    expect(eventsOf(s, 'over')).toEqual([{ k: 'over', who: winner }]);
  });

  test('what is over stays as it is', () => {
    const s = smallMission();

    endMission(s, true);
    endMission(s, false, 'Too late.');

    expect(s.over).toBe(0);
    expect(eventsOf(s, 'over')).toHaveLength(1);
  });
});
