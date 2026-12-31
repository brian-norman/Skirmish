// Sign here: walk more wagons home than the Magpie.
import { expect, test } from 'vitest';
import { parcelsMission } from '../../../../src/campaign/missions/parcels.ts';
import { FOE, ME, NOBODY, begin, linesOf, placesOf, runScript, troopCount } from './staging.ts';

test('the player and the Magpie live on either side of a river with two bridges', () => {
  const s = begin(parcelsMission);

  const [[homeX]] = placesOf(s, 'base', ME);
  const [[nestX]] = placesOf(s, 'base', FOE);
  expect(homeX).toBeLessThan(800);
  expect(nestX).toBeGreaterThan(800);
  expect(s.bridges).toHaveLength(2);
  expect(placesOf(s, 'barracks', NOBODY)).toHaveLength(4);
  expect(troopCount(s, ME)).toBe(18);
  expect(parcelsMission.goal(s)).toMatchObject({ text: 'Bring wagons home: 0 of 4', k: 0, foe: 0 });
});

test('wagons come in pairs, never more than two at a time', () => {
  const s = begin(parcelsMission);
  const waits: number[] = [];
  for (let i = 0; i < 4; i++) {
    s.t = s.mission.at;
    runScript(parcelsMission, s);
    waits.push(Math.round(s.mission.at - s.t));
  }
  expect(s.drops).toMatchObject([
    { k: 'wagon', x: 610, y: 570 },
    { k: 'wagon', x: 1010, y: 560 },
  ]);
  expect(waits.slice(0, 2)).toEqual([14, 24]);
});

test('a wagon that nobody walks never rots', () => {
  const s = begin(parcelsMission);
  s.t = s.mission.at;
  runScript(parcelsMission, s);
  s.t += 100;

  runScript(parcelsMission, s);

  expect(s.drops[0].left).toBe(s.t);
});

test('the Postmaster has the player sign for a wagon on its way', () => {
  const s = begin(parcelsMission);
  s.t = s.mission.at;
  runScript(parcelsMission, s);
  Object.assign(s.drops[0], { capBy: ME, cap: 1 });

  runScript(parcelsMission, s);

  expect(linesOf(s)).toContain('Postmaster: “Sign here. And here. And here.”');
});

test.each([
  { who: 'the player', seat: ME },
  { who: 'the Magpie', seat: FOE },
])('it is over when $who has brought four home', ({ seat }) => {
  const s = begin(parcelsMission);
  s.players[seat].opened = 3;
  runScript(parcelsMission, s);
  expect(s.over).toBeNull();

  s.players[seat].opened = 4;
  runScript(parcelsMission, s);

  expect(s.over).toBe(seat);
});
