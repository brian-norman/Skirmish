// King of the fair: wear the paper crown the longest.
import { expect, test } from 'vitest';
import { kingMission } from '../../../../src/campaign/missions/king.ts';
import { DAY } from '../../../../src/campaign/time.ts';
import { FOE, ME, NOBODY, THIRD as MASON, begin, linesOf, placesOf, runScript } from './staging.ts';

test('five live round a pond, everyone for themselves', () => {
  const s = begin(kingMission);

  expect(s.players.map((player) => player.mind)).toEqual([null, 'magpie', 'mason', 'bees', 'post']);
  expect(new Set(s.players.map((player) => player.team)).size).toBe(5);
  for (const { id } of s.players) expect(placesOf(s, 'base', id)).toHaveLength(1);
  expect(s.lakes).toHaveLength(1);
  expect(placesOf(s, 'barracks', NOBODY)).toHaveLength(5);
});

test('it is played by the rules of an ordinary war', () => {
  const s = begin(kingMission);
  expect(s.mission.real).toBe(true);
  expect(s.scripted).toBe(false);
});

test('days with the crown count for whoever wears it', () => {
  const s = begin(kingMission);
  s.crown = MASON;

  runScript(kingMission, s, DAY / 2);

  expect(s.mission.worn).toEqual([0, 0, 0.5, 0, 0]);
  expect(linesOf(s)).toEqual(['Mason: “It is not level.”']);
});

test('the panel shows the player and the best of the others', () => {
  const s = begin(kingMission);
  expect(kingMission.goal(s)).toMatchObject({ k: 0, foe: 0, foeText: 'Nobody else has worn it yet' });

  s.mission.worn = [0.5, 0.2, 1, 0, 0.9];

  expect(kingMission.goal(s)).toMatchObject({
    text: 'Wear the crown: 0.5 of 2 days',
    foe: 0.5,
    foeText: 'Mason: 1.0 days',
  });
});

test('everyone is told when somebody has nearly won', () => {
  const s = begin(kingMission);
  s.mission.worn[FOE] = 1.6;
  runScript(kingMission, s);
  expect(linesOf(s)).toEqual(['The Magpie is nearly king of the fair']);
});

test.each([
  { who: 'the player', seat: ME, over: ME },
  { who: 'the Magpie', seat: FOE, over: FOE },
  { who: 'the Mason', seat: MASON, over: FOE },
])('two days with the crown for $who decide it', ({ seat, over }) => {
  const s = begin(kingMission);
  s.mission.worn[seat] = 2;
  runScript(kingMission, s);
  expect(s.over).toBe(over);
});
