// The lesson never comes to a dead end, whatever the learner does.
import { describe, expect, test } from 'vitest';
import type { State } from '../../../src/sim.ts';
import * as Lesson from '../../../src/tutorial.ts';
import type { StepId } from '../../../src/tutorial.ts';
import { ME, places, RED, rivalBase } from '../../../src/tutorial/places.ts';
import { addSquad } from '../../../src/tutorial/scene.ts';

const care = (s: State, id: StepId) =>
  Lesson.care(
    s,
    Lesson.STEPS.findIndex((step) => step.id === id),
  );
const theMap = () => Lesson.build(false, [0, 1]);

describe('taking their base', () => {
  test.each([
    { id: 'crown', capBy: -1, cap: 0 },
    { id: 'take', capBy: ME, cap: 0.5 },
  ] as const)('is only allowed at the end: $id', ({ id, capBy, cap }) => {
    const s = theMap();
    Object.assign(rivalBase(s), { capBy: ME, cap: 0.5 });

    care(s, id);

    expect(rivalBase(s)).toMatchObject({ capBy, cap });
  });
});

test('they take nothing of yours', () => {
  const s = theMap();
  const own = s.structs.filter((struct) => struct.o === ME);
  for (const struct of own) Object.assign(struct, { capBy: RED, cap: 0.9 });

  care(s, 'take');

  for (const struct of own) expect(struct).toMatchObject({ capBy: -1, cap: 0 });
});

test.each([
  { left: 6, after: 6 },
  { left: 5, after: 15 },
  { left: 1, after: 11 },
])('with $left troops at home the learner has $after', ({ left, after }) => {
  const s = theMap();
  let kept = 0;
  s.troops = s.troops.filter((troop) => troop.o === RED || kept++ < left);

  care(s, 'crown');

  expect(s.troops.filter((troop) => troop.o === ME)).toHaveLength(after);
});

describe('rivals who stand about', () => {
  const outIn = (count: number) => {
    const s = theMap();
    const ids = addSquad(s, RED, count, places.bait);
    return { s, band: s.troops.filter((troop) => ids.includes(troop.id)) };
  };

  test('come looking for the learner at once, and then every few seconds', () => {
    const { s, band } = outIn(5);
    care(s, 'wood');
    expect(band.every((troop) => troop.moving)).toBe(true);

    for (const troop of band) Object.assign(troop, { moving: false, tx: troop.x, ty: troop.y });
    s.t += 3.9;
    care(s, 'wood');
    expect(band.some((troop) => troop.moving)).toBe(false);

    s.t += 0.2;
    care(s, 'wood');
    expect(band.every((troop) => troop.moving)).toBe(true);
  });

  test('stay in their camp for the charge', () => {
    const { s, band } = outIn(5);

    care(s, 'charge');

    expect(band.some((troop) => troop.moving)).toBe(false);
  });

  test('the last of a raid that drags on go home', () => {
    const { s, band } = outIn(3);
    care(s, 'wood');
    s.t += 31;

    care(s, 'wood');

    for (const troop of band) {
      expect(Math.hypot(troop.tx - places.foe[0], troop.ty - places.foe[1])).toBeLessThan(150);
    }
  });
});
