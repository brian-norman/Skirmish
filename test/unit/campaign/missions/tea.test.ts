// Tea at four: walk the tea trolley past the Magpie to the Duchess.
import { expect, test } from 'vitest';
import * as Campaign from '../../../../src/campaign.ts';
import { teaMission } from '../../../../src/campaign/missions/tea.ts';
import type { MissionWar, Point } from '../../../../src/sim/types.ts';
import {
  FOE,
  ME,
  THIRD as DUCHESS,
  begin,
  linesOf,
  runScript,
  setClock,
  station,
  troopCount,
} from './staging.ts';

const START: Point = [420, 760];
const FIRST_PLACE: Point = [620, 590];

const trolleyOf = (s: MissionWar<'tea'>) => s.drops.find((drop) => drop.id === s.mission.cart)!;

test('the trolley waits near the player, and the Duchess is a friend', () => {
  const s = begin(teaMission);

  expect(trolleyOf(s)).toMatchObject({ x: START[0], y: START[1], own: ME });
  expect(Campaign.look(s, trolleyOf(s))).toBe('trolley');
  expect(s.players[DUCHESS]).toMatchObject({ mind: 'duchess', team: s.players[ME].team });
  expect(troopCount(s, ME)).toBe(22 + 3);
  expect(teaMission.goal(s)).toMatchObject({ k: 0, foe: 0, foeText: 'Tea is cold in 4 days' });
});

test('the trolley and the next place on its way are pointed out', () => {
  const s = begin(teaMission);

  expect(teaMission.marks(s)).toMatchObject([
    { at: START, r: 66 },
    { at: START, tag: 'Tea trolley' },
    { at: FIRST_PLACE, r: 30 },
  ]);
});

test('three troops cannot move it, and four walk it along', () => {
  const s = begin(teaMission);
  runScript(teaMission, s, 1);
  expect(s.mission.went).toBe(0);

  station(s, ME, 1, START);
  runScript(teaMission, s, 1);

  expect(s.mission.went).toBe(11);
  expect(trolleyOf(s).x).toBeGreaterThan(START[0]);
  expect(teaMission.goal(s).k).toBeGreaterThan(0);
});

test('a rival beside it stops it', () => {
  const s = begin(teaMission);
  station(s, ME, 10, START);
  station(s, FOE, 1, START);

  runScript(teaMission, s, 1);

  expect(s.mission.went).toBe(0);
});

test('the player’s troops never open it', () => {
  const s = begin(teaMission);
  Object.assign(trolleyOf(s), { capBy: ME, cap: 0.5 });

  runScript(teaMission, s);

  expect(trolleyOf(s)).toMatchObject({ capBy: -1, cap: 0 });
});

test('at each place the Duchess gets more hopeful', () => {
  const s = begin(teaMission);
  station(s, ME, 4, FIRST_PLACE);
  Object.assign(trolleyOf(s), { x: FIRST_PLACE[0] - 1, y: FIRST_PLACE[1] });

  runScript(teaMission, s);

  expect(s.mission.leg).toBe(1);
  expect(linesOf(s)).toContain('Duchess: “I am laying your place, next to mine.”');
});

test('the Magpie goes for the trolley when it is time', () => {
  const s = begin(teaMission);
  s.t = s.mission.next;

  runScript(teaMission, s);

  const thieves = s.troops.filter((troop) => troop.o === FOE && troop.moving);
  expect(thieves).toHaveLength(5);
  expect(s.mission.next).toBeGreaterThan(s.t);
});

test('it is won when the trolley has reached the last place', () => {
  const s = begin(teaMission);
  s.mission.leg = 4;
  runScript(teaMission, s);
  expect(s.over).toBe(ME);
});

test.each<{ how: string; lose: (s: MissionWar<'tea'>) => void; why: RegExp }>([
  { how: 'the Magpie has the trolley', lose: (s) => (s.drops = []), why: /most of the scones/ },
  { how: 'it is Friday', lose: (s) => setClock(s, 4), why: /tea is cold/ },
])('it is lost when $how', ({ lose, why }) => {
  const s = begin(teaMission);
  lose(s);
  runScript(teaMission, s);
  expect(s.over).toBe(FOE);
  expect(s.mission.why).toMatch(why);
});
