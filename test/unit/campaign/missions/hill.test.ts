// The high ground: hold the hilltop before the Mason has a tower on it.
import { expect, test } from 'vitest';
import { HILLTOP } from '../../../../src/campaign/maps/hilltop.ts';
import { hillMission } from '../../../../src/campaign/missions/hill.ts';
import { DAY } from '../../../../src/campaign/time.ts';
import type { MissionWar } from '../../../../src/sim/types.ts';
import {
  FOE,
  ME,
  NOBODY,
  begin,
  countHeadedFor,
  linesOf,
  placesOf,
  runScript,
  setClock,
  station,
} from './staging.ts';

/** Nobody is on the hilltop or anywhere else. */
function emptyHill() {
  const s = begin(hillMission);
  s.troops = [];
  return s;
}

test('the Mason is on the top first, behind a wall', () => {
  const s = begin(hillMission);
  runScript(hillMission, s);

  expect(s.mission.zone).toMatchObject({ who: FOE, mixed: false });
  expect(s.walls.some((wall) => wall.o === FOE && Math.hypot(wall.x1 - 800, wall.y1 - 550) < 130)).toBe(true);
  expect(hillMission.marks(s)).toEqual([{ at: HILLTOP, r: 92 }]);
  expect(hillMission.goal(s)).toMatchObject({ text: 'Hold the hilltop: 0.0 of 4 days', k: 0 });
});

test.each([
  { on: 'the player alone', seats: [ME], who: ME, held: 0.5, built: 0 },
  { on: 'the Mason alone', seats: [FOE], who: FOE, held: 0, built: 0.5 },
  { on: 'both', seats: [ME, FOE], who: NOBODY, held: 0, built: 0 },
  { on: 'nobody', seats: [], who: NOBODY, held: 0, built: 0 },
])('with $on there, time counts for them', ({ seats, who, held, built }) => {
  const s = emptyHill();
  for (const seat of seats) station(s, seat, 1, HILLTOP);

  runScript(hillMission, s, DAY / 2);

  expect(s.mission.zone.who).toBe(who);
  expect(s.mission).toMatchObject({ held, built });
});

test('taking the top is announced, and the ring round it goes', () => {
  const s = emptyHill();
  station(s, ME, 1, HILLTOP);

  runScript(hillMission, s);

  expect(linesOf(s)).toEqual(['The top is yours. Now keep it', 'Mason: “I will be back at noon. Sharp.”']);
  expect(hillMission.marks(s)).toEqual([]);
});

test('the Mason gathers at nine and marches at noon, from Thursday on up both sides', () => {
  const s = begin(hillMission);
  station(s, FOE, 40, [1370, 440]);
  setClock(s, 3, 9);
  runScript(hillMission, s);
  const band = s.mission.band;
  expect(band).toHaveLength(32);
  expect(countHeadedFor(s, band, [1150, 540]), 'below the top').toBe(32);

  setClock(s, 3, 12);
  runScript(hillMission, s);

  expect(countHeadedFor(s, band, HILLTOP)).toBe(20);
  expect(countHeadedFor(s, band, [520, 890])).toBe(12);
});

test('it is won after four days on the top', () => {
  const s = begin(hillMission);
  s.mission.held = 4;
  runScript(hillMission, s);
  expect(s.over).toBe(ME);
});

test('it is lost when the Mason has had three, and the tower stands', () => {
  const s: MissionWar<'hill'> = begin(hillMission);
  s.mission.built = 3;

  runScript(hillMission, s);

  expect(s.over).toBe(FOE);
  expect(placesOf(s, 'castle', FOE)).toEqual([HILLTOP]);
});
