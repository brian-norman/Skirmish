// The siege crate of the endgame: when it is announced, and where.
import { describe, expect, test } from 'vitest';
import { quickest } from '../../../src/sim/ground/ways.ts';
import { scheduleSiegeCrate, sieging } from '../../../src/sim/phases/siege.ts';
import { RULES } from '../../../src/sim/rules.ts';
import { addStruct, addWall } from '../../../src/sim/things.ts';
import type { State } from '../../../src/sim/types.ts';
import { emptyWar, withLake } from './small-war.ts';

const DAY = RULES.daySeconds;

/** The endgame between bases at these places, one for each player, with a siege crate due now. */
function endgame(...bases: [x: number, y: number][]) {
  const war = emptyWar(bases.length);
  bases.forEach(([x, y], pid) => addStruct(war, 'base', pid, x, y));
  war.t = war.final = 5 * DAY;
  war.siegeAt = war.t + RULES.final.fall;
  return war;
}
const duel = () => endgame([200, 400], [800, 400]);

/** How long everyone walks to the siege crate. */
const walks = (war: State) =>
  war.structs.map((base) => quickest(war, base.x, base.y, war.drops[0].x, war.drops[0].y).cost);
const unfairness = (war: State) => Math.max(...walks(war)) - Math.min(...walks(war));

describe('the siege crate', () => {
  test('is announced, and the next is due at a dawn', () => {
    const war = duel();
    const lands = war.siegeAt;

    scheduleSiegeCrate(war);

    const [crate] = war.drops;
    expect(crate).toMatchObject({ k: 'siege', at: lands, capBy: -1, cap: 0 });
    expect(war.ev).toEqual([{ k: 'drop', x: crate.x, y: crate.y, kind: 'siege' }]);
    expect(war.siegeAt % DAY).toBe(0);
    expect(war.siegeAt - lands).toBeGreaterThanOrEqual(DAY / 2);
  });

  test.each<[string, (war: State) => unknown]>([
    ['before the endgame', (war) => (war.final = null)],
    ['when things go by a script', (war) => (war.scripted = true)],
    ['before it is due', (war) => (war.siegeAt += 1)],
  ])('does not come %s', (_, prevent) => {
    const war = duel();
    prevent(war);
    const before = JSON.stringify(war);

    scheduleSiegeCrate(war);

    expect(JSON.stringify(war)).toBe(before);
  });

  test('is left out while the last one lies there', () => {
    const war = duel();
    scheduleSiegeCrate(war);
    const next = war.siegeAt;
    war.t = next;

    scheduleSiegeCrate(war);

    expect(war.drops).toHaveLength(1);
    expect(war.siegeAt).toBeGreaterThan(next);
  });

  test('is looked for again soon when there is no room', () => {
    const war = duel();
    war.woods = [[500, 400, 2000]];
    const due = war.siegeAt;

    scheduleSiegeCrate(war);

    expect(war.drops).toEqual([]);
    expect(war.siegeAt).toBe(due + 2);
  });
});

describe('the siege crate lands about as far from everyone', () => {
  test.each<[string, () => State]>([
    ['in a duel', duel],
    ['between three', () => endgame([200, 200], [800, 200], [500, 700])],
    ['with a lake in the middle', () => withLake(duel())],
  ])('%s', (_, begin) => {
    const war = begin();

    scheduleSiegeCrate(war);

    expect(war.drops).toHaveLength(1);
    expect(unfairness(war)).toBeLessThan(60);
  });

  test('and away from walls, if there is a choice', () => {
    const war = duel();
    for (let y = 300; y < 500; y += 20) addWall(war, 0, 480, y, 520, y);

    scheduleSiegeCrate(war);

    const [{ x, y }] = war.drops;
    expect(war.walls.every((wall) => Math.hypot(wall.x1 + 20 - x, wall.y1 - y) >= 45)).toBe(true);
  });
});

test('siege power lasts until its moment, and older saves have none', () => {
  const war = emptyWar(3);
  war.t = 100;
  war.players[0].siege = 101;
  war.players[1].siege = 100;
  delete war.players[2].siege;

  expect([0, 1, 2, -1].map((pid) => sieging(war, pid))).toEqual([true, false, false, false]);
});
