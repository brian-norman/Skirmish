// The steps of the practice map, one at a time: what each sets up, when it is done, and what passing it over leaves behind. Whether their fights
// end is ../practice-map.test.ts.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { State } from '../../../src/sim.ts';
import * as Lesson from '../../../src/tutorial.ts';
import type { LessonView, StepId } from '../../../src/tutorial.ts';
import { campBarracks, ME, places, RED, rivalBase } from '../../../src/tutorial/places.ts';
import { addSquad, removeRivalsAway } from '../../../src/tutorial/scene.ts';

const SCREENS = [
  { screen: 'a phone', portrait: true },
  { screen: 'a desk', portrait: false },
];
const view = (s: State, more: Partial<LessonView> = {}): LessonView => ({
  ...{ s, sel: 0, busy: false, touch: true, foe: 'Yellow', wait: 0, now: 0, paused: false },
  ...more,
});
const indexOf = (id: StepId) => Lesson.STEPS.findIndex((step) => step.id === id);

/** The practice map at the beginning of a step, with all before it passed over. */
function at(id: StepId, portrait = false) {
  const s = Lesson.build(portrait, [0, 1]);
  for (const step of Lesson.STEPS.slice(0, indexOf(id))) {
    step.enter?.(s);
    step.skip?.(s);
  }
  const step = Lesson.STEPS[indexOf(id)];
  step.enter?.(s);
  return { s, step, isDone: () => step.done(view(s)) };
}
const mine = (s: State) => s.troops.filter((troop) => troop.o === ME);
/** Has the learner's troops stand at a place, as if they had walked there. */
function standAt(s: State, [x, y]: readonly [number, number], count = 99) {
  for (const troop of mine(s).slice(0, count)) {
    Object.assign(troop, { x, y, tx: x, ty: y, moving: false, high: 1 });
  }
}

describe.each(SCREENS)('on $screen', ({ portrait }) => {
  test.each([
    ['charge', removeRivalsAway],
    ['crown', (s: State) => (campBarracks(s).o = ME)],
    ['crate', (s: State) => (s.players[ME].inv.strike = 1)],
    ['strike', (s: State) => (s.players[ME].inv.strike = 0)],
    ['wood', (s: State) => (s.lured = true)],
    ['slope', (s: State) => (s.duel!.over = true)],
    ['hill', (s: State) => standAt(s, places.hill)],
    ['uphill', removeRivalsAway],
    ['bridge', (s: State) => standAt(s, places.over)],
    ['lake', (s: State) => standAt(s, places.shore)],
    ['siege', (s: State) => (s.players[ME].siege = s.t + 10)],
  ] as [StepId, (s: State) => unknown][])('%s is done once it is, and not before', (id, follow) => {
    const { s, isDone } = at(id, portrait);
    // Whoever the step before left standing here is not what this one asks for.
    if (id === 'bridge' || id === 'lake') standAt(s, places.me);
    expect(isDone()).toBe(false);

    follow(s);

    expect(isDone()).toBe(true);
  });

  test('the last one ends with the war', () => {
    const { s, isDone } = at('take', portrait);
    rivalBase(s).o = ME;

    expect(isDone()).toBe(false);
    expect(s.players[RED].stand).toBe(true);
  });

  test.each(Lesson.STEPS.map((step) => step.id))('%s says something short, and points at the map', (id) => {
    const { s, step } = at(id, portrait);

    for (const sel of [0, 1]) {
      expect(step.say(view(s, { sel })).length).toBeLessThan(170);
    }
    for (const mark of step.mark?.(view(s)) ?? []) {
      expect(Sim.offMap(s, ...mark.at!)).toBe(false);
    }
  });
});

test('a strike that is still falling is not over', () => {
  const { s, isDone } = at('strike');
  Sim.place(s, ME, 'strike', ...places.gate);

  expect(s.players[ME].inv.strike).toBe(0);
  expect(isDone()).toBe(false);
});

test('the ambush is sprung once eight lie in wait', () => {
  const { s, step } = at('wood');
  standAt(s, places.me);
  standAt(s, places.wood, 7);
  step.tick!(s, view(s));
  expect(s.lured).toBe(false);

  standAt(s, places.wood, 8);
  step.tick!(s, view(s));

  expect(s.lured).toBe(true);
  expect(s.troops.filter((troop) => troop.o === RED && troop.moving)).toHaveLength(5);
});

test.each([
  { settled: 4, coming: 0, held: false },
  { settled: 5, coming: 0, held: true },
  { settled: 5, coming: 1, held: false },
  { settled: 12, coming: 3, held: true },
])('the hill with $settled on it and $coming to come', ({ settled, coming, held }) => {
  const { s, isDone } = at('hill');
  standAt(s, places.me);
  standAt(s, places.hill, settled);
  for (const troop of mine(s).slice(settled, settled + coming)) {
    Object.assign(troop, { tx: places.hill[0], ty: places.hill[1], moving: true });
  }

  expect(isDone()).toBe(held);
});

test.each([
  ['crate', 'strike'],
  ['siege', 'siege'],
] as [StepId, string][])('a crate that is lost in the step %s comes again', (id, kind) => {
  const { s, step } = at(id);
  s.drops = [];

  step.tick!(s, view(s));

  expect(s.drops).toMatchObject([{ k: kind }]);
});

describe('the slow duel', () => {
  const round = Lesson.WAIT + Lesson.ROLL + Lesson.SHOW;
  /** Runs it frame by frame, and gives the seconds at which the dice are thrown. */
  function watch(seconds: number, paused = false) {
    const { s, step, isDone } = at('slope');
    const rolls: number[] = [];
    for (let frame = 1; frame <= seconds * 20; frame++) {
      const now = 500 + frame / 20;
      if (step.tick!(s, view(s, { now, paused })) === 'roll') rolls.push((frame - 1) / 20);
    }
    return { rolls, isDone, step, s };
  }

  test('throws the dice once each round, and is over after two', () => {
    const { rolls, isDone } = watch(2 * round + 1);

    expect(rolls).toHaveLength(2);
    expect(rolls[0]).toBeCloseTo(Lesson.WAIT, 0);
    expect(rolls[1]).toBeCloseTo(round + Lesson.WAIT, 0);
    expect(isDone()).toBe(true);
  });

  test('stands still while the game does', () => {
    const { rolls, s } = watch(2 * round, true);

    expect(rolls).toEqual([]);
    expect(s.duel!.t).toBe(0);
  });

  test('says how it went once the dice have landed', () => {
    const before = watch(Lesson.WAIT);
    const after = watch(Lesson.WAIT + Lesson.ROLL + 1);

    expect(before.step.say(view(before.s))).toContain('This is a hill');
    expect(after.step.say(view(after.s))).toContain('Your best die counts');
  });
});

describe('new troops', () => {
  test('come up round a place, with ids of their own, and stand still', () => {
    const s = Lesson.build(false, [0, 1]);

    const ids = addSquad(s, RED, 6, [500, 500], 1);

    const squad = s.troops.filter((troop) => ids.includes(troop.id));
    expect(new Set(s.troops.map((troop) => troop.id)).size).toBe(s.troops.length);
    expect(squad).toHaveLength(6);
    for (const troop of squad) {
      expect(troop).toMatchObject({ o: RED, a: 1, moving: false });
      expect(Math.hypot(troop.x - 500, troop.y - 500)).toBeLessThan(20);
    }
  });

  // They are copies of one of the learner's troops, so with none left there is nothing to copy.
  test.fails('come up even when the learner has nobody left', () => {
    const s = Lesson.build(false, [0, 1]);
    s.troops = s.troops.filter((troop) => troop.o !== ME);

    Lesson.care(s, indexOf('crown'));

    expect(mine(s)).toHaveLength(10);
  });
});
