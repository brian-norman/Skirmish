// Notice to quit: hold the house against the Major's charges, until the Magpie picks a side.
import { expect, test } from 'vitest';
import { POSTS } from '../../../../src/campaign/maps/valley.ts';
import * as Campaign from '../../../../src/campaign.ts';
import { siegeMission } from '../../../../src/campaign/missions/siege.ts';
import type { Point } from '../../../../src/sim/types.ts';
import {
  FOE,
  ME,
  STEP,
  THIRD as MAGPIE,
  begin,
  countHeadedFor,
  linesOf,
  placesOf,
  runScript,
  setClock,
  troopCount,
} from './staging.ts';

const HOUSE: Point = [850, 600];
const BACK_YARD: Point = [965, 940];
const MAGPIE_STAND: Point = [955, 635];

test('the player has the house, the posts, and a castle and walls to put up', () => {
  const s = begin(siegeMission);

  expect(placesOf(s, 'base', ME)).toEqual([HOUSE]);
  expect(placesOf(s, 'barracks', ME)).toEqual(POSTS);
  expect(s.players[ME].inv).toMatchObject({ castle: 1, wall: 12 });
  expect(s.players[MAGPIE].team, 'the Magpie is on nobody’s side').toBe(MAGPIE);
  expect(siegeMission.goal(s)).toMatchObject({ text: 'Keep your base: 4 days to go', k: 0 });
});

test('a column forms up two hours before it charges at the house', () => {
  const s = begin(siegeMission);
  setClock(s, 0, 15);
  runScript(siegeMission, s);
  const column = s.mission.band;
  expect(column).toHaveLength(16);

  setClock(s, 0, 16);
  runScript(siegeMission, s);

  expect(countHeadedFor(s, column, HOUSE)).toBe(16);
  expect(linesOf(s)).toContain('The Major charges');
});

test.each([
  { day: 0, hour: 6, foeText: 'Next charge at four', sent: 0 },
  { day: 0, hour: 20, foeText: 'Next charge at eight', sent: 1 },
  { day: 3, hour: 20, foeText: 'No more charges', sent: 7 },
])('the panel says "$foeText"', ({ day, hour, foeText, sent }) => {
  const s = begin(siegeMission);
  setClock(s, day, hour);
  s.mission.sent = sent;
  expect(siegeMission.goal(s).foeText).toBe(foeText);
});

test('the panel warns when somebody is in the base', () => {
  const s = begin(siegeMission);
  s.structs.find((struct) => struct.k === 'base' && struct.o === ME)!.cap = 0.4;
  expect(siegeMission.goal(s)).toMatchObject({ foe: 0.4, foeText: 'They are in your base!' });
});

test('last stands happen from the second day on', () => {
  const s = begin(siegeMission);
  runScript(siegeMission, s);
  expect(s.scripted).toBe(true);
  setClock(s, 1);
  runScript(siegeMission, s);
  expect(s.scripted).toBe(false);
});

test('the Magpie comes to the back door, and then takes the player’s side', () => {
  const s = begin(siegeMission);
  s.mission.sent = 2; // leave the Major out of it
  const hers = troopCount(s, MAGPIE);
  setClock(s, 0, 20);
  runScript(siegeMission, s);
  const looters = s.mission.pals![MAGPIE].band;
  expect(looters).toHaveLength(16);
  expect(troopCount(s, MAGPIE)).toBe(hers + 16);
  expect(countHeadedFor(s, looters, BACK_YARD)).toBe(16);
  expect(s.players[MAGPIE].team).toBe(MAGPIE);

  setClock(s, 1, 12);
  runScript(siegeMission, s);

  expect(s.players[MAGPIE].team).toBe(ME);
  expect(countHeadedFor(s, looters, MAGPIE_STAND)).toBe(16);
  expect(s.ev).toContainEqual(expect.objectContaining({ k: 'join', o: MAGPIE }));
  expect(s.mission.tune).toBe('magpie');
});

test('it is won on Friday', () => {
  const s = begin(siegeMission);
  setClock(s, 3, 23);
  runScript(siegeMission, s);
  expect(s.over).toBeNull();
  setClock(s, 4);
  runScript(siegeMission, s);
  expect(s.over).toBe(ME);
});

test('it is lost with the base, whoever else still stands', () => {
  const s = begin(siegeMission);
  s.players[ME].alive = false;
  Campaign.step(s, STEP);
  expect(s.over).toBe(FOE);
});
