// What hills, forests and lakes look like: circles round [0, 0], drawn anew at every try and not yet at any place on the map.
// Whoever finds no room for a big one in half the tries gets a small one.
import { rnd } from '../chance.ts';
import { cos, sin, TAU } from '../exact-math.ts';
import type { Circle, Growth, HillForm, State, WoodForm } from '../types.ts';

/** Puts a form on the map: its middle at (x, y), turned by the angle whose cosine is `c` and whose sine is `q`. */
export const placeForm = (form: Circle[], x: number, y: number, c: number, q: number) =>
  form.map(([u, v, r]): Circle => [
    Math.round(x + u * c - v * q),
    Math.round(y + u * q + v * c),
    Math.round(r),
  ]);

/**
 * A chain of `n` circles, bent into an arc. step: how far apart they are, in radii. bend: the angle from one to the next.
 * size: the share of `r` that each gets.
 */
const chainOf = (n: number, r: number, step: number, bend: number, size: (i: number) => number = () => 1) =>
  Array.from({ length: n }, (_, i): Circle => {
    const u = i - (n - 1) / 2;
    const a = u * bend;
    const d = bend ? (step * r) / bend : 0;
    return bend ? [sin(a) * d, (1 - cos(a)) * d, r * size(i)] : [u * step * r, 0, r * size(i)];
  });

/** The same form, facing any way. */
const turnedAtRandom = (s: State, form: Circle[]) => {
  const a = rnd(s) * TAU;
  return placeForm(form, 0, 0, cos(a), sin(a));
};

/** Draws one of the names in `odds`, which add up to 1. */
const drawForm = <K extends string>(s: State, odds: Record<K, number>): K => {
  let q = rnd(s);
  for (const k in odds) if ((q -= odds[k]) < 0) return k;
  return (Object.keys(odds) as K[])[0]; // as `odds` has no other keys
};

/** The forms a hill can have, about `r` in size. */
const HILLS: Record<HillForm, (s: State, r: number) => Circle[]> = {
  // the steps of a chain lie close enough together for its top to be one long ridge
  pair: (s, r) => [
    [0, 0, r],
    [r * 0.6, 0, r * 0.78],
  ],
  tor: (s, r) => [[0, 0, r * 1.3]],
  ridge: (s, r) => chainOf(4, r * 0.82, 0.74, (rnd(s) - 0.5) * 0.7),
  horns: (s, r) => chainOf(5, r * 0.74, 0.78, 0.8 + rnd(s) * 0.12),
  range: (s, r) => {
    const b = 0.85 + rnd(s) * 0.15;
    return chainOf(5 + Math.floor(rnd(s) * 3), r * 0.86, 0.74, (rnd(s) - 0.5) * 0.45, (i) => (i % 2 ? b : 1));
  },
};

/** The forms a forest can have, about `r` in size. */
const WOODS: Record<WoodForm, (s: State, r: number) => Circle[]> = {
  clump: (s, r) => {
    const out: Circle[] = [[0, 0, r]];
    for (let i = 0; i < 3; i++) {
      out.push([cos(i * 2.1) * r * 0.95, sin(i * 2.1) * r * 0.95, r * (0.6 + rnd(s) * 0.3)]);
    }
    return out;
  },
  grove: (s, r) => [
    [0, 0, r * 0.8],
    [r * 0.7, 0, r * 0.6],
  ],
  belt: (s, r) =>
    chainOf(5 + Math.floor(rnd(s) * 2), r * 0.8, 1, (rnd(s) - 0.5) * 0.7, () => 0.8 + rnd(s) * 0.4),
  great: (s, r) => {
    const out: Circle[] = [[0, 0, r * 1.25]];
    for (let i = 0; i < 6; i++) {
      out.push([cos((i * TAU) / 6) * r * 1.35, sin((i * TAU) / 6) * r * 1.35, r * (0.6 + rnd(s) * 0.4)]);
    }
    return out;
  },
};

/** Hills of about `r0` and up, all of one form: `form`, or one drawn at the first try. */
export const hillGrowth = (r0: number, form?: HillForm): Growth => {
  let k: HillForm | null = null;
  return (s, tries) => {
    k ||= form || drawForm(s, { pair: 0.3, tor: 0.2, ridge: 0.3, horns: 0.2 });
    return turnedAtRandom(s, HILLS[tries < 20 ? k : 'pair'](s, r0 + rnd(s) * 20));
  };
};

/** Forests, all of one form: `form`, or one drawn at the first try. `big` ones are bigger, and more often great. */
export const woodGrowth = (big?: boolean, form?: WoodForm): Growth => {
  let k: WoodForm | null = null;
  return (s, tries) => {
    k ||= form || drawForm(s, { clump: 0.35, belt: 0.35, great: big ? 0.3 : 0.15, grove: 0.15 });
    return turnedAtRandom(s, WOODS[tries < 20 ? k : 'clump'](s, 40 + rnd(s) * 14 + (big ? 12 : 0)));
  };
};

/** Room for a lake: a radius of about `r0` at first, and less with every try. */
export const lakeGrowth = (s: State, r0: number): Growth => {
  let r = r0;
  return (s) => [[0, 0, (r = Math.max(82, r * 0.96)) + rnd(s) * 24]];
};

/** Room for a small lake. */
export const pondGrowth: Growth = (s) => [[0, 0, 50 + rnd(s) * 22]];
