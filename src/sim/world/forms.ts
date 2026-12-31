// What hills, forests and lakes look like: circles round [0, 0], drawn anew at every try and not yet at any place on the map.
// Whoever finds no room for a big one in half the tries gets a small one.
import { rnd } from '../chance.ts';
import { cos, sin, TAU } from '../exact-math.ts';
import type { Circle, Growth, HillForm, State, WoodForm } from '../types.ts';

/** From this try on, hills and forests take their smallest form. It is half of the tries that growth.ts makes. */
const TRIES_FOR_BIG_FORMS = 20;

/** The size of a forest before chance adds to it, and how much more the big ones have. */
const WOOD_SIZE = 40;
const BIG_WOOD_EXTRA = 12;

/** A lake that finds no room shrinks to this share at every try, but never below this radius. */
const LAKE_SHRINKS_TO = 0.96;
const SMALLEST_LAKE = 82;

/** Puts a form on the map: its middle at (x, y), turned by the angle with this cosine and sine. */
export const placeForm = (form: Circle[], x: number, y: number, cosTurn: number, sinTurn: number): Circle[] =>
  form.map(([formX, formY, radius]): Circle => [
    Math.round(x + formX * cosTurn - formY * sinTurn),
    Math.round(y + formX * sinTurn + formY * cosTurn),
    Math.round(radius),
  ]);

/**
 * A chain of circles, bent into an arc. step: how far apart they are, in radii. bend: the angle from one to the next, 0 for a straight chain.
 * sizeOf: the share of `radius` that each gets, asked once for each circle in turn, so it may draw random numbers.
 */
export const chainOf = (
  count: number,
  radius: number,
  step: number,
  bend: number,
  sizeOf: (i: number) => number = () => 1,
): Circle[] =>
  Array.from({ length: count }, (_, i): Circle => {
    const fromMiddle = i - (count - 1) / 2;
    const size = radius * sizeOf(i);
    if (!bend) return [fromMiddle * step * radius, 0, size];
    const angle = fromMiddle * bend;
    const arcRadius = (step * radius) / bend;
    return [sin(angle) * arcRadius, (1 - cos(angle)) * arcRadius, size];
  });

/** The same form, facing any way. One random draw. */
const turnedAtRandom = (s: State, form: Circle[]) => {
  const angle = rnd(s) * TAU;
  return placeForm(form, 0, 0, cos(angle), sin(angle));
};

/** Draws one of the names in `odds`, which add up to 1. One random draw. */
const drawForm = <Form extends string>(s: State, odds: Record<Form, number>): Form => {
  let left = rnd(s);
  for (const form in odds) {
    left -= odds[form];
    if (left < 0) return form;
  }
  return (Object.keys(odds) as Form[])[0]; // as `odds` has no other keys
};

/** The forms a hill can have, about `size` in radius. */
const HILLS: Record<HillForm, (s: State, size: number) => Circle[]> = {
  // the steps of a chain lie close enough together for its top to be one long ridge
  pair: (s, size) => [
    [0, 0, size],
    [size * 0.6, 0, size * 0.78],
  ],
  tor: (s, size) => [[0, 0, size * 1.3]],
  ridge: (s, size) => chainOf(4, size * 0.82, 0.74, (rnd(s) - 0.5) * 0.7),
  horns: (s, size) => chainOf(5, size * 0.74, 0.78, 0.8 + rnd(s) * 0.12),
  range: (s, size) => {
    const everyOther = 0.85 + rnd(s) * 0.15;
    const count = 5 + Math.floor(rnd(s) * 3);
    const bend = (rnd(s) - 0.5) * 0.45;
    return chainOf(count, size * 0.86, 0.74, bend, (i) => (i % 2 ? everyOther : 1));
  },
};

/** The forms a forest can have, about `size` in radius. */
const WOODS: Record<WoodForm, (s: State, size: number) => Circle[]> = {
  clump: (s, size) => {
    const circles: Circle[] = [[0, 0, size]];
    for (let i = 0; i < 3; i++) {
      const angle = i * 2.1; // about a third of a turn
      circles.push([cos(angle) * size * 0.95, sin(angle) * size * 0.95, size * (0.6 + rnd(s) * 0.3)]);
    }
    return circles;
  },
  grove: (s, size) => [
    [0, 0, size * 0.8],
    [size * 0.7, 0, size * 0.6],
  ],
  belt: (s, size) => {
    const count = 5 + Math.floor(rnd(s) * 2);
    const bend = (rnd(s) - 0.5) * 0.7;
    return chainOf(count, size * 0.8, 1, bend, () => 0.8 + rnd(s) * 0.4);
  },
  great: (s, size) => {
    const circles: Circle[] = [[0, 0, size * 1.25]];
    for (let i = 0; i < 6; i++) {
      const angle = (i * TAU) / 6;
      circles.push([cos(angle) * size * 1.35, sin(angle) * size * 1.35, size * (0.6 + rnd(s) * 0.4)]);
    }
    return circles;
  },
};

/** Hills of about `size` and up, all of one form: `form`, or one drawn at the first try. */
export const hillGrowth = (size: number, form?: HillForm): Growth => {
  let chosen: HillForm | null = null;
  return (s, tries) => {
    chosen ??= form ?? drawForm(s, { pair: 0.3, tor: 0.2, ridge: 0.3, horns: 0.2 });
    const make = HILLS[tries < TRIES_FOR_BIG_FORMS ? chosen : 'pair'];
    return turnedAtRandom(s, make(s, size + rnd(s) * 20));
  };
};

/** Forests, all of one form: `form`, or one drawn at the first try. `big` ones are bigger, and more often great. */
export const woodGrowth = (big?: boolean, form?: WoodForm): Growth => {
  let chosen: WoodForm | null = null;
  return (s, tries) => {
    chosen ??= form ?? drawForm(s, { clump: 0.35, belt: 0.35, great: big ? 0.3 : 0.15, grove: 0.15 });
    const make = WOODS[tries < TRIES_FOR_BIG_FORMS ? chosen : 'clump'];
    return turnedAtRandom(s, make(s, WOOD_SIZE + rnd(s) * 14 + (big ? BIG_WOOD_EXTRA : 0)));
  };
};

/** Room for a lake: a radius of about `firstRadius` at first, and less with every try. */
export const lakeGrowth = (s: State, firstRadius: number): Growth => {
  let radius = firstRadius;
  return () => {
    radius = Math.max(SMALLEST_LAKE, radius * LAKE_SHRINKS_TO);
    return [[0, 0, radius + rnd(s) * 24]];
  };
};

/** Room for a small lake. */
export const pondGrowth: Growth = (s) => [[0, 0, 50 + rnd(s) * 22]];
