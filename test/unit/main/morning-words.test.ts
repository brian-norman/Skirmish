// What the morning says.
import { describe, expect, test } from 'vitest';
import { cardName, giftFor } from '../../../src/main/morning-words.ts';
import { RULES } from '../../../src/sim.ts';
import type { State } from '../../../src/sim.ts';
import { setClock } from '../campaign/small-mission.ts';
import { emptyWar } from '../sim/small-war.ts';
import { onMission } from './small-table.ts';

const { late } = RULES.final;
const WALLS = `You receive ${RULES.dailyWalls} walls.`;

/** The morning of a day. final: the day on which the endgame began. */
function morning(day: number, final: number | null = null, s: State = emptyWar(4)) {
  setClock(s, day, 0);
  s.final = final === null ? null : final * RULES.daySeconds;
  return s;
}
/** The same with a wall of ours far from any base. */
function withLooseWall(s: State) {
  s.walls.push({ id: s.next++, o: 0, x1: 100, y1: 100, x2: 140, y2: 100, hp: 10 });
  return s;
}

describe('what everybody receives', () => {
  test.each([
    ['on an ordinary day', morning(2), WALLS],
    [
      'the day before the endgame has to come',
      morning(late - 1),
      `${WALLS} The endgame begins tomorrow: walls will crumble and takeovers go twice as fast.`,
    ],
    ['the day it has to come', morning(late), `${WALLS} The endgame begins today.`],
    ['when it begins with this morning', morning(3, 3), `${WALLS} The endgame begins today.`],
    ['when it has begun before', morning(4, 3.2), 'The endgame: no free walls, and those standing crumble.'],
    ['in a story, where the endgame has no day', morning(late - 1, null, onMission().s), WALLS],
  ])('%s', (_, s, words) => {
    expect(giftFor(s, 0)).toBe(words);
  });
});

describe('walls away from a base', () => {
  const WARNING = `${WALLS} Walls away from a base lose a third of their strength.`;

  test('are warned of', () => {
    expect(giftFor(withLooseWall(morning(2)), 0)).toBe(WARNING);
  });

  test.each([
    ["when they are somebody else's", withLooseWall(morning(2)), 1],
    ['in a story', withLooseWall(morning(2, null, onMission().s)), 0],
  ])('are not %s', (_, s, seat) => {
    expect(giftFor(s, seat)).toBe(WALLS);
  });

  test('give way to news of the endgame', () => {
    expect(giftFor(withLooseWall(morning(late)), 0)).toBe(`${WALLS} The endgame begins today.`);
  });
});

test.each([
  ['barracks', 'Barracks'],
  ['castle', 'Castle'],
  ['strike', 'Airstrike'],
  ['wall', `${RULES.wallBundle} walls`],
] as const)('the card for %s says %s', (piece, name) => {
  expect(cardName(piece)).toBe(name);
});
