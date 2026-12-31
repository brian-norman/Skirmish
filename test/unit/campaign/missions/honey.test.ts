// Bedtime for bees: hold most of the Beekeeper's hives at once.
import { expect, test } from 'vitest';
import { HIVES } from '../../../../src/campaign/maps/twins-orchard.ts';
import { honeyMission } from '../../../../src/campaign/missions/honey.ts';
import { FOE, ME, NOBODY, begin, hand, linesOf, placesOf, runScript, setClock, station } from './staging.ts';

test('all five hives are the Beekeeper’s, and the old wall stands', () => {
  const s = begin(honeyMission);

  expect(placesOf(s, 'barracks', FOE)).toEqual(HIVES);
  expect(placesOf(s, 'barracks', NOBODY)).toHaveLength(2);
  expect(s.walls.filter((wall) => wall.x1 === 730 && wall.x2 === 730).length).toBeGreaterThan(10);
  expect(honeyMission.goal(s)).toMatchObject({ text: 'Hold the hives: 0 of 4', k: 0 });
  expect(honeyMission.marks(s).filter((mark) => mark.r)).toHaveLength(5);
});

test('the panel says whether the swarm sleeps', () => {
  const s = begin(honeyMission);
  setClock(s, 1, 12);
  expect(honeyMission.goal(s).foeText).toBe('Swarm awake, 4 days to go');
  setClock(s, 1, 23);
  expect(honeyMission.goal(s).foeText).toBe('Swarm asleep, 4 days to go');
});

test('the first nightfall is the Beekeeper’s to tell, later ones are a notice', () => {
  const s = begin(honeyMission);
  setClock(s, 0, 23);
  runScript(honeyMission, s);
  expect(linesOf(s)).toContain('Beekeeper: “Shh. Bedtime.”');
  runScript(honeyMission, s);
  expect(linesOf(s), 'once a night').toEqual([]);

  setClock(s, 1, 23);
  runScript(honeyMission, s);

  expect(linesOf(s)).toContain('Dusk. The swarm goes to sleep');
});

test('the swarm flies out by day to a hive in trouble, and stays in bed at night', () => {
  const s = begin(honeyMission);
  station(s, ME, 5, HIVES[0]);

  setClock(s, 1, 23);
  runScript(honeyMission, s);
  expect(s.mission.out).toEqual([]);
  setClock(s, 2, 12);
  runScript(honeyMission, s);

  expect(s.mission).toMatchObject({ to: HIVES[0].join() });
  expect(s.mission.out!.length).toBeGreaterThan(5);
});

test('it is won with any four hives at once', () => {
  const s = begin(honeyMission);
  hand(s, ME, HIVES.slice(0, 3));
  runScript(honeyMission, s);
  expect(s.over).toBeNull();

  hand(s, ME, [HIVES[4]]);
  runScript(honeyMission, s);

  expect(s.over).toBe(ME);
});

test('it is lost on Saturday', () => {
  const s = begin(honeyMission);
  setClock(s, 5);
  runScript(honeyMission, s);
  expect(s.over).toBe(FOE);
});
