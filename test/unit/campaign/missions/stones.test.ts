// A hand with the stones: hold the quarries while the Mason builds a bridge.
import { expect, test } from 'vitest';
import { stonesMission } from '../../../../src/campaign/missions/stones.ts';
import { DAY } from '../../../../src/campaign/time.ts';
import type { Point } from '../../../../src/sim/types.ts';
import {
  FOE,
  ME,
  NOBODY,
  THIRD as MASON,
  begin,
  hand,
  linesOf,
  placesOf,
  runScript,
  setClock,
} from './staging.ts';

const QUARRIES: Point[] = [
  [450, 480],
  [1120, 800],
  [1210, 290],
];

test('the quarries are nobody’s, and only the footbridge stands', () => {
  const s = begin(stonesMission);

  expect(placesOf(s, 'barracks', NOBODY)).toEqual([...QUARRIES, [470, 900]]);
  expect(s.bridges).toHaveLength(1);
  expect(s.players[MASON].team).toBe(s.players[ME].team);
  expect(stonesMission.goal(s)).toMatchObject({ text: 'Hold the quarries: 0 of 3', k: 0 });
});

test('quarries that are not ours are pointed out', () => {
  const s = begin(stonesMission);
  hand(s, ME, [QUARRIES[0]]);
  hand(s, MASON, [QUARRIES[1]]);

  const ringed = stonesMission.marks(s).filter((mark) => mark.r);

  expect(ringed).toMatchObject([{ at: QUARRIES[2] }]);
  expect(stonesMission.goal(s).text).toBe('Hold the quarries: 2 of 3');
});

test('every quarry of the player’s or the Mason’s sends stone', () => {
  const s = begin(stonesMission);
  hand(s, ME, QUARRIES.slice(0, 2));
  hand(s, MASON, [QUARRIES[2]]);

  runScript(stonesMission, s, DAY);

  expect(s.mission.stone).toBe(3);
  expect(linesOf(s)).toContain('Mason: “Three quarries. You are quick.”');
});

test('it is won with the stone for the bridge, which then stands', () => {
  const s = begin(stonesMission);
  s.mission.stone = 8;

  runScript(stonesMission, s);

  expect(s.over).toBe(ME);
  expect(s.bridges).toHaveLength(2);
  expect(s.bridges[0]).toEqual([860, 525, 1, 0]);
});

test('it is lost on Saturday, after a warning on Friday', () => {
  const s = begin(stonesMission);
  setClock(s, 4);
  runScript(stonesMission, s);
  expect(linesOf(s)).toContain('Friday. The Duchess wants her bridge at dawn');
  expect(s.over).toBeNull();

  setClock(s, 5);
  runScript(stonesMission, s);

  expect(s.over).toBe(FOE);
});
