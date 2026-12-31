// Copies of the war: which of those that come from outside can be used, and going on from one.
import './browser.ts';
import { beforeEach, describe, expect, test } from 'vitest';
import { isCopyOf, isPlain, loadCopy, openingOf, shotOf } from '../../../src/net/copy.ts';
import { newWar } from '../../../src/net/war.ts';
import type { OnlineWar } from '../../../src/net/types.ts';
import type { LoggedCommand } from '../../../src/protocol.ts';
import * as Sim from '../../../src/sim.ts';
import { copyOfBen, sent, settings, sitInWar } from './room.ts';

let war: OnlineWar;
beforeEach(() => {
  war = newWar(settings(), 0);
});

describe('a copy from somebody else', () => {
  test('can be used if it is of this war', () => {
    expect(isCopyOf(war, copyOfBen())).toBe(true);
  });

  type Copy = ReturnType<typeof copyOfBen>;
  test.each<{ name: string; spoil: (copy: Copy) => unknown }>([
    { name: 'without a state', spoil: (copy) => ({ ...copy, s: undefined }) },
    { name: 'with a state that is a word', spoil: (copy) => ({ ...copy, s: 'war' }) },
    { name: 'without troops', spoil: (copy) => ({ ...copy, s: { ...copy.s, troops: undefined } }) },
    { name: 'on a map that is far too large', spoil: (copy) => ({ ...copy, s: { ...copy.s, w: 1e6 } }) },
    { name: 'without a time', spoil: (copy) => ({ ...copy, s: { ...copy.s, t: null } }) },
    { name: 'of the campaign', spoil: (copy) => ({ ...copy, s: { ...copy.s, mission: 'hill' } }) },
    { name: 'with teams', spoil: (copy) => ({ ...copy, s: { ...copy.s, teams: 1 } }) },
    {
      name: 'with a player too few',
      spoil: (copy) => ({ ...copy, s: { ...copy.s, players: copy.s.players.slice(1) } }),
    },
    {
      name: 'with somebody in another team',
      spoil: (copy) => {
        copy.s.players[1].team = 0;
        return copy;
      },
    },
    {
      name: 'with markup in it',
      spoil: (copy) => ({ ...copy, s: { ...copy.s, climate: '<img src=x onerror=alert(1)>' } }),
    },
    { name: 'that has played more turns than it received', spoil: (copy) => ({ ...copy, recv: 99 }) },
    { name: 'in the fourth step of a turn', spoil: (copy) => ({ ...copy, sub: 3 }) },
    { name: 'with a command that is no list', spoil: (copy) => ({ ...copy, hist: ['go'] }) },
    { name: 'with counts for two people', spoil: (copy) => ({ ...copy, done: [0, 0] }) },
    { name: 'with a count below 0', spoil: (copy) => ({ ...copy, done: [0, 0, -1] }) },
    { name: 'without the seats that the computer plays', spoil: (copy) => ({ ...copy, gone: undefined }) },
    { name: 'with an era that has no name', spoil: (copy) => ({ ...copy, eras: [[5, 0]] }) },
    { name: 'that is null', spoil: () => null },
    { name: 'that is a number', spoil: () => 5 },
  ])('cannot be used $name', ({ spoil }) => {
    // `as`: that it is none is the point.
    expect(isCopyOf(war, spoil(copyOfBen()) as Copy)).toBe(false);
  });

  // Whoever sends it can so set `ai` on every list on the page. The seat of a command that has not been played has to be a number.
  test.fails('cannot be used with a command from a seat that is a word', () => {
    // `as`: a seat is a number.
    const hist = [[101, '__proto__', ['ai']]] as unknown as LoggedCommand[];

    expect(isCopyOf(war, copyOfBen({ hist }))).toBe(false);
  });
});

test.each([
  { value: [1, null, true, 'word', { a: [] }], plain: true },
  { value: '', plain: true },
  { value: 'two words', plain: false },
  { value: 'x'.repeat(21), plain: false },
  { value: undefined, plain: false },
  { value: { 'a-b': 1 }, plain: false },
  { value: JSON.parse('{"__proto__":1}'), plain: false },
  { value: [[[[[[[[1]]]]]]]], plain: true },
  { value: [[[[[[[[[1]]]]]]]]], plain: false },
])('$value is plain: $plain', ({ value, plain }) => {
  expect(isPlain(value)).toBe(plain);
});

test('whoever loads a copy goes on exactly as the one who gave it', () => {
  const { war: bens } = sitInWar({ recv: 53, at: 51, stepsDone: 2, done: [1, 4, 0], gone: new Set([2]) });
  bens.log = [
    [50, 1, ['go', 1, 1, '*']],
    [52, 0, ['go', 2, 2, '*']],
  ];
  const shot = sent(shotOf(bens, bens.s!));

  const state = loadCopy(war, shot);

  expect(Sim.mark(state)).toBe(Sim.mark(bens.s!));
  expect(war.s).toBe(state);
  expect(war).toMatchObject({ recv: 53, at: 51, stepsDone: 2, floor: 51, done: [1, 4, 0], lastNumber: 1 });
  expect(war.log).toEqual([[52, 0, ['go', 2, 2, '*']]]);
  expect(war.gone).toEqual(new Set([2]));
  expect(war).toMatchObject({ live: false, running: false, q: [], back: null, mark: null });
});

describe('opening the war again', () => {
  const log: LoggedCommand[] = [10, 20, 30].map((turn) => [turn, 1, ['go', turn, 0, '*']]);

  test.each([
    { after: 0, floor: 0, low: 0, turns: [10, 20, 30] },
    { after: 10, floor: 0, low: 10, turns: [20, 30] },
    { after: 5, floor: 20, low: 20, turns: [30] },
  ])('after turn $after, with a log from $floor', ({ after, floor, low, turns }) => {
    Object.assign(war, { log, floor, recv: 40 });

    const opening = openingOf(war, after);

    expect(opening).toMatchObject({ w: war.id, seats: ['ana', 'ben', 'cleo'], turn: 40, low });
    expect(opening.log!.map(([turn]) => turn)).toEqual(turns);
  });

  test('with more commands than the relay takes, only from the last turn on', () => {
    const long: LoggedCommand[] = Array.from({ length: 70 }, (_, i) => [
      i + 1,
      1,
      ['go', 0, 0, 'x'.repeat(3000)],
    ]);
    Object.assign(war, { log: long, recv: 90 });

    expect(openingOf(war, 0)).toMatchObject({ low: 90, log: [] });
  });
});
