// What has to hold for whatever anybody sends, and for any war, tried with a different few hundred each time. A failure says which seed
// and path to give to fc.assert to see the same again.
// fc.assert promises its result, also for a property without anything to wait for. Without the await a false one does not fail its test.
import * as fc from 'fast-check';
import { expect, test } from 'vitest';
import * as AI from '../../src/ai.ts';
import * as Sim from '../../src/sim.ts';
import type { State } from '../../src/sim.ts';
import { SECOND, STEP } from '../support/staged-war.ts';

const PLAYERS = 3;
const PIECES = ['barracks', 'castle', 'strike'];

const start = (seed: number) => Sim.create({ players: PLAYERS, seed, human: false });
const copy = (state: State): State => JSON.parse(JSON.stringify(state));

function run(state: State, steps: number) {
  for (let i = 0; i < steps; i++) {
    Sim.step(state, STEP);
    AI.step(state, STEP, 'normal');
    state.ev.length = 0;
  }
}

// Numbers that might be on the map, and all that might be sent instead of one.
const coordinate = fc.oneof(
  { weight: 3, arbitrary: fc.integer({ min: 0, max: 1500 }) },
  fc.double(),
  fc.anything(),
);
const spot = [coordinate, coordinate] as const;
const something = fc.oneof(
  fc.anything(),
  fc.array(fc.anything()),
  fc.tuple(fc.constant('go'), ...spot, fc.oneof(fc.constant('*'), fc.string(), fc.anything())),
  fc.tuple(fc.constant('put'), fc.oneof(fc.constantFrom(...PIECES), fc.anything()), ...spot),
  fc.tuple(fc.constant('wall'), fc.oneof(fc.array(fc.tuple(...spot, ...spot)), fc.anything())),
  fc.tuple(fc.constant('pick'), fc.oneof(fc.constantFrom(0, 1), fc.anything())),
  fc.constant(['yield']),
);

const isNumber = (value: unknown) => typeof value === 'number' && Number.isFinite(value);
const isPiece = (wall: unknown) => Array.isArray(wall) && wall.length === 4 && wall.every(isNumber);

// Does it have the shape of a `Command`? Whether it is also allowed at the moment is another matter.
function isCommand(value: unknown) {
  if (!Array.isArray(value)) return false;
  const [kind, first, second, third] = value as unknown[];
  if (kind === 'go') return isNumber(first) && isNumber(second);
  if (kind === 'put') return PIECES.includes(first as string) && isNumber(second) && isNumber(third);
  if (kind === 'wall') return Array.isArray(first) && first.some(isPiece);
  if (kind === 'pick') return first === 0 || first === 1;
  return kind === 'yield';
}

test('whatever is sent, nothing breaks, and only a command changes anything', async () => {
  const war = start(5);
  run(war, 60 * SECOND);
  const everything = JSON.stringify(war);
  const mark = Sim.mark(war);

  await fc.assert(
    fc.property(something, fc.integer({ min: -1, max: PLAYERS }), (sent, pid) => {
      const state: State = JSON.parse(everything);

      Sim.apply(state, pid, sent);

      if (!isCommand(sent)) {
        expect(Sim.mark(state)).toBe(mark);
        expect(JSON.stringify(state)).toBe(everything);
      }
      // The war can go on.
      Sim.step(state, STEP);
      expect(Sim.mark(copy(state))).toBe(Sim.mark(state));
    }),
    { numRuns: 500 },
  );
});

test('a war that was saved goes on exactly as it would have', async () => {
  const seed = fc.integer({ min: 1, max: 1e6 });
  const savedAfter = fc.integer({ min: 0, max: 120 * SECOND });

  await fc.assert(
    fc.property(seed, savedAfter, fc.array(something, { maxLength: 5 }), (number, steps, commands) => {
      const war = start(number);
      run(war, steps);
      const saved = copy(war);

      for (const state of [war, saved]) {
        for (const command of commands) Sim.apply(state, 0, command);
      }

      for (let second = 0; second < 20; second++) {
        run(war, SECOND);
        run(saved, SECOND);
        expect(Sim.mark(saved)).toBe(Sim.mark(war));
      }
      expect(copy(saved)).toEqual(copy(war));
    }),
    { numRuns: 30 },
  );
});
