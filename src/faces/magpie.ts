// The Magpie's portrait.
import type { Mood } from '../campaign/state.ts';
import { blush, both, dot, GOLD, INK, PAPER, path } from './drawing.ts';
import type { Head, Side } from './drawing.ts';
import { brightEye } from './features.ts';

const SKIN = '#f6d0b3';
const SHADE = '#d9977a';
const FRECKLE = '#b86f4c';
const LIP = '#d9596a';
const LIP_LINE = '#8a2f3f';
const EYES = { iris: '#c07a10', light: '#f2b63a', fold: SHADE };
const FRECKLES = [
  [18, 18],
  [25, 22],
  [32, 17],
];

const crop = path(
  'M-60 30Q-71 -8 -67 -44Q-78 -48 -86 -62Q-70 -62 -62 -74Q-62 -94 -76 -110Q-50 -110 -36 -101Q-26 -122 -8 -134Q-7 -120 2 -110Q18 -124 42 -124Q34 -114 36 -104Q58 -106 78 -92Q66 -88 65 -76Q78 -66 88 -46Q76 -49 68 -43Q71 -8 60 30Q52 26 46 14H-46Q-52 26 -60 30Z',
  INK,
  7,
);
const neck = path('M-15 50V92L0 112L15 92V50Z', SKIN, 7) + path('M-12 74Q0 83 13 72', 'none', 5, SHADE);
const shirt = path('M-34 104L0 128L34 104V134H-34Z', PAPER, 6);
const jacket = (own: string) =>
  path('M-104 134Q-98 112 -60 102L-46 74L-20 100L-6 134ZM104 134Q98 112 60 102L46 74L20 100L6 134Z', own, 8);
const collar = path('M-46 78L-40 104L-24 112M46 78L40 104L24 112', 'none', 5);
const necklace = path('M-15 88Q0 97 15 88', 'none', 7);
const earring = dot(-47, 34, 8, GOLD, 5.5);
const face = path('M-45 -58V4Q-42 28 -29 46Q-13 66 0 67Q13 66 29 46Q42 28 45 4V-58Z', SKIN, 7.5);
const nose = path('M-5 20Q0 25 6 19', 'none', 3.8, '#bd7355');
const fringe = path(
  'M-51 20Q-58 -50 -22 -78H30Q58 -56 51 20Q50 -14 44 -34L37 -54Q35 -42 26 -33Q23 -46 11 -58Q0 -40 -21 -33Q-15 -45 -17 -56Q-36 -42 -44 -24Q-49 -6 -51 20Z',
  INK,
  5,
);
const whiteLock = path('M4 -112Q36 -84 26 -44Q21 -54 13 -61Q17 -84 4 -112Z', PAPER, 0);
const sheen = path(
  'M-50 -62Q-44 -76 -30 -84M-28 -58Q-18 -72 -6 -76M46 -74Q54 -62 55 -46',
  'none',
  4.5,
  '#4a5590',
);

function cheekAndEye(side: Side, mood: Mood): string {
  const freckles = FRECKLES.map(([x, y]) => dot(side * x, y, 1.7, FRECKLE));
  const eye = brightEye(side, mood === 'glad' ? 2 : 1, EYES);
  return blush(side * 28, 23, 10, 6, '#ee7f6d', '.4') + eye + freckles.join('');
}
// The one on the right is always up, unless she is cross.
function brows(mood: Mood): string {
  const lines =
    mood === 'cross' ? 'M-39 -28L-11 -20M39 -28L11 -20' : 'M-40 -22Q-26 -30 -11 -24M11 -28Q27 -41 42 -25';
  return path(lines, 'none', 5.5);
}
function mouth(mood: Mood): string {
  if (mood === 'glad') {
    const lips = path('M-15 40Q4 44 22 32Q21 54 5 56Q-10 55 -15 40Z', LIP, 3.5, LIP_LINE);
    const teeth = path('M-11 42.5Q4 46 19 36Q17 45 5 47Q-6 48 -11 42.5Z', PAPER, 0);
    return lips + teeth;
  }
  if (mood === 'cross') return path('M-11 47Q-3 38 1 41Q6 37 13 45Q2 51 -11 47Z', LIP, 3, LIP_LINE);
  const lips = path('M-13 41Q-3 37 2 40Q9 37 19 33Q14 51 3 51Q-8 50 -13 41Z', LIP, 3, LIP_LINE);
  const crookedGrin = path('M-15 40Q4 47 21 32', 'none', 2.8, LIP_LINE);
  return lips + crookedGrin;
}

/** All points: a choppy crop nobody has combed, with one white feather of a lock in it, freckles, an eyebrow that is always up, a crooked grin, a turned-up collar, and somebody else's earring. */
export const magpie: Head = {
  near: [-96, -128, 192],
  draw: (own, mood) => [
    crop,
    neck,
    shirt,
    jacket(own),
    collar,
    necklace,
    earring,
    face,
    both((side) => cheekAndEye(side, mood)),
    brows(mood),
    nose,
    mouth(mood),
    fringe,
    whiteLock,
    sheen,
  ],
};
