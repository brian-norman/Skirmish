// What the events of a war leave on the map, and how they shake it (src/render/effect-list.ts).
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { SeenEvent } from '../../../src/seen.ts';
import { effects, takeInEvents } from '../../../src/render/effect-list.ts';
import { beats, lunges, motion, rattles } from '../../../src/render/motion.ts';
import type { Effect, Frame } from '../../../src/render/types.ts';
import { emptyWar } from '../sim/small-war.ts';
import { frame } from './pretend-canvas.ts';

type EventOf<Kind extends SeenEvent['k']> = Extract<SeenEvent, { k: Kind }>;

/** The middle of the screen, and a place far beyond its edge. */
const HERE = { x: 500, y: 400 };
const FAR = { x: 5000, y: 400 };

const duel = (changes: Partial<EventOf<'duel'>> = {}): SeenEvent => ({
  k: 'duel',
  ...HERE,
  a: [0, 6, 0, 11],
  b: [1, 3, 0, 22],
  ux: 0.6,
  uy: 0.8,
  w: 0,
  trump: false,
  ...changes,
});
const die = (changes = {}): SeenEvent => ({ k: 'die', ...HERE, o: 1, ...changes });
const hit: SeenEvent = { k: 'hit', ...HERE, o: 1, id: 5, by: 11 };
const take = (changes: Partial<EventOf<'take'>> = {}): SeenEvent => ({
  k: 'take',
  ...HERE,
  id: 3,
  o: 1,
  was: 2,
  b: 'barracks',
  prize: 0,
  ...changes,
});
const out = (changes = {}): SeenEvent => ({ k: 'out', ...HERE, who: 2, by: 1, gave: false, ...changes });
const boom = (changes = {}): SeenEvent => ({ k: 'boom', ...HERE, o: 1, ...changes });

function takeIn(events: SeenEvent[], view: Partial<Frame> = {}) {
  takeInEvents({ ...emptyWar(3), ev: events }, frame(view));
}
const bits = () => effects.filter((effect): effect is Extract<Effect, { k: 'bit' }> => effect.k === 'bit');
/** Fills the map with this many effects that nothing else takes the place of. */
function fillWith(count: number) {
  for (let i = 0; i < count; i++) effects.push({ k: 'break', ...FAR, o: 1, since: 99, lasts: 0.5 });
}

beforeEach(() => {
  effects.length = 0;
  motion.shake = 0;
  for (const list of [lunges, rattles, beats]) list.clear();
});
afterEach(() => vi.restoreAllMocks());

describe('effects', () => {
  test.each<{ event: SeenEvent; lasts: number }>([
    { event: duel(), lasts: 0.48 },
    { event: die(), lasts: 0.4 },
    { event: hit, lasts: 0.2 },
    { event: take(), lasts: 0.9 },
    { event: { k: 'break', ...HERE, o: 1 }, lasts: 0.5 },
    { event: { k: 'build', ...HERE, o: 1 }, lasts: 0.5 },
    { event: { k: 'stand', ...HERE, o: 1, on: true }, lasts: 1 },
    { event: boom(), lasts: 0.8 },
    { event: { k: 'open', ...HERE, o: 1, kind: 'rush', n: 0, from: -1 }, lasts: 1.6 },
    { event: { k: 'turn', ...HERE, o: 1 }, lasts: 0.7 },
  ])('$event.k is shown as it is for $lasts seconds', ({ event, lasts }) => {
    takeIn([event]);

    expect(effects).toEqual([{ ...event, since: 100, lasts }]);
  });

  test('somebody out is shown in the colour of whoever took their last base', () => {
    takeIn([out()], { calm: true });

    expect(effects).toEqual([{ ...out(), o: 1, since: 100, lasts: 1.5 }]);
  });

  test.each<SeenEvent>([
    { k: 'stand', ...HERE, o: 1, on: false },
    { k: 'spawn', id: 3 },
    { k: 'day', day: 2 },
    { k: 'crown', o: 1, was: -1 },
    { k: 'join', o: 1, ...HERE },
  ])('$k leaves nothing', (event) => {
    takeIn([event]);

    expect(effects).toEqual([]);
    expect(motion.shake).toBe(0);
  });

  test.each([
    { event: duel(), most: 260 },
    { event: die(), most: 360 },
    { event: hit, most: 200 },
  ])('$event.k is left out when there are $most effects already', ({ event, most }) => {
    fillWith(most - 1);
    takeIn([event]);
    expect(effects).toHaveLength(most);

    takeIn([{ ...event, x: 0 } as SeenEvent]);
    expect(effects).toHaveLength(most);
  });

  test('a building that is taken always shows', () => {
    fillWith(500);
    takeIn([take()]);

    expect(effects.at(-1)?.k).toBe('take');
  });
});

describe('dice', () => {
  test.each([
    { apart: 'beside it', place: { x: HERE.x + 43, y: HERE.y + 39 }, count: 1 },
    { apart: 'further across', place: { x: HERE.x + 44, y: HERE.y }, count: 2 },
    { apart: 'further down', place: { x: HERE.x, y: HERE.y + 40 }, count: 2 },
  ])('there is one pair to a patch of ground: $apart', ({ place, count }) => {
    takeIn([duel(), duel(place)]);

    expect(effects).toHaveLength(count);
  });

  test('the patch is free again after four fifths of their time', () => {
    takeIn([duel()]);
    takeIn([duel()], { now: 100.38 });
    expect(effects).toHaveLength(1);

    takeIn([duel()], { now: 100.39 });
    expect(effects).toHaveLength(2);
  });

  test('of those rolled at once, golden ones take the place of others', () => {
    takeIn([duel(), duel({ x: HERE.x + 60 }), duel({ x: HERE.x + 30, trump: true }), duel()]);

    expect(effects.map((effect) => effect.trump)).toEqual([true]);
  });

  test('golden ones do not take the place of dice from an earlier frame, or of golden ones', () => {
    takeIn([duel()]);
    takeIn([duel({ trump: true })], { now: 100.1 });
    expect(effects.map((effect) => effect.trump)).toEqual([false]);

    effects.length = 0;
    takeIn([duel({ trump: true, w: 0 }), duel({ trump: true, w: 1 })]);
    expect(effects).toMatchObject([{ w: 0 }]);
  });
});

describe('little movements', () => {
  const events: SeenEvent[] = [duel(), hit, { k: 'spawn', id: 3 }];

  test('both in a duel lunge at each other, a wall rattles and a building beats', () => {
    takeIn(events);

    expect([...lunges]).toEqual([
      [11, [100, 0.6, 0.8]],
      [22, [100, -0.6, -0.8]],
    ]);
    expect([...rattles]).toEqual([[5, 100]]);
    expect([...beats]).toEqual([[3, 100]]);
  });

  test('none of them with reduced motion, though the effects are still there', () => {
    takeIn(events, { calm: true });

    expect(lunges.size + rattles.size + beats.size).toBe(0);
    expect(effects.map((effect) => effect.k)).toEqual(['duel', 'hit']);
  });
});

describe('shaking', () => {
  test.each<{ what: string; event: SeenEvent; near: number }>([
    { what: 'somebody is out', event: out(), near: 16 },
    { what: 'a base is taken', event: take({ b: 'base' }), near: 12 },
    { what: 'an airstrike lands', event: boom(), near: 11 },
    { what: 'we take a building', event: take({ o: 0 }), near: 4 },
    { what: 'we lose a building', event: take({ was: 0 }), near: 4 },
    { what: 'rivals take a building from each other', event: take(), near: 0 },
    { what: 'a wall breaks', event: { k: 'break', ...HERE, o: 1 }, near: 2 },
    { what: 'a troop falls', event: die(), near: 0 },
  ])('when $what the ground shakes by $near pixels, and by a quarter from afar', ({ event, near }) => {
    takeIn([event]);
    expect(motion.shake).toBe(near);

    motion.shake = 0;
    takeIn([{ ...event, ...FAR } as SeenEvent]);
    expect(motion.shake).toBe(near / 4);
  });

  test('things just beyond the edge of the screen count as near', () => {
    takeIn([boom({ x: 500 + 400 + 79 })]);
    expect(motion.shake).toBe(11);

    motion.shake = 0;
    takeIn([boom({ x: 500 + 400 + 80 })]);
    expect(motion.shake).toBe(11 / 4);
  });

  test('the hardest counts, up to 18, and a weaker one takes nothing away', () => {
    takeIn([boom(), boom(), { k: 'break', ...HERE, o: 1 }]);
    expect(motion.shake).toBe(11);

    motion.shake = 30;
    takeIn([boom()]);
    expect(motion.shake).toBe(18);
  });

  test.each([
    { who: 'with reduced motion', view: { calm: true } },
    { who: 'for somebody who only watches', view: { me: null } },
  ])('nothing shakes and nothing flies off $who', ({ view }) => {
    takeIn([out(), take({ b: 'base' }), boom()], view);

    expect(motion.shake).toBe(0);
    expect(effects.map((effect) => effect.k)).toEqual(['out', 'take', 'boom']);
  });
});

describe('bits that fly off', () => {
  test.each([
    { what: 'a base falls in sight', event: take({ b: 'base' }), count: 30 },
    { what: 'a base falls out of sight', event: take({ b: 'base', ...FAR }), count: 0 },
    { what: 'a barracks falls', event: take(), count: 0 },
    { what: 'somebody is out', event: out(), count: 54 },
    { what: 'somebody is out, out of sight', event: out(FAR), count: 54 },
  ])('$count when $what', ({ event, count }) => {
    takeIn([event]);

    expect(bits()).toHaveLength(count);
  });

  test('the draws are, in this order: angle, speed, radius and time', () => {
    const draws = [0.25, 0.5, 0.75, 1];
    let drawn = 0;
    vi.spyOn(Math, 'random').mockImplementation(() => draws[drawn++ % draws.length]);

    takeIn([take({ b: 'base' })]);

    expect(drawn).toBe(30 * 4);
    expect(bits()[0]).toMatchObject({ ...HERE, vy: 90 + 115, radius: 7.5, o: 1, since: 100 });
    expect(bits()[0].vx).toBeCloseTo(0);
    expect(bits()[0].lasts).toBeCloseTo(1.3);
  });

  test('those of somebody who is out fly faster', () => {
    vi.spyOn(Math, 'random').mockReturnValue(1);

    takeIn([out()]);

    expect(Math.hypot(bits()[0].vx, bits()[0].vy)).toBeCloseTo(90 + 420);
  });

  test('two in three have the colour of whoever is out, the others of who did it', () => {
    takeIn([out()]);

    expect(
      bits()
        .slice(0, 6)
        .map((bit) => bit.o),
    ).toEqual([1, 2, 2, 1, 2, 2]);
  });

  test('there are never more than 420 effects because of them', () => {
    fillWith(400);
    takeIn([out()]);

    expect(effects).toHaveLength(420);
  });
});
