// The Duchess's portrait.
import type { Mood } from '../campaign/state.ts';
import { blush, both, dot, GOLD, PAPER, path } from './drawing.ts';
import type { Head, Side } from './drawing.ts';
import { brightEye } from './features.ts';

const SKIN = '#fbe0cd';
const SHADE = '#e2a78c';
const HAIR = '#8f4526';
const HAIR_SHINE = '#c97a45';
const LIP = '#e0405a';
const LIP_LINE = '#8e2138';
const EYES = { iris: '#1f7d74', light: '#4fc0ae', fold: SHADE };
const PEARLS = [
  [-25, 92],
  [-17, 99],
  [-9, 104],
  [0, 106],
  [9, 104],
  [17, 99],
  [25, 92],
];

const longHair = path(
  'M0 -114Q58 -114 69 -62Q75 -34 65 -12Q57 8 75 28Q91 48 77 70Q69 84 81 100Q62 120 41 104Q30 96 16 92H-16Q-30 96 -41 104Q-62 120 -81 100Q-69 84 -77 70Q-91 48 -75 28Q-57 8 -65 -12Q-75 -34 -69 -62Q-58 -114 0 -114Z',
  HAIR,
);
const waves = both((side) => {
  const outer = `M${side * 58} -22Q${side * 48} 8 ${side * 63} 30Q${side * 76} 50 ${side * 62} 72Q${side * 57} 84 ${side * 63} 96`;
  const inner = `M${side * 48} 34Q${side * 58} 54 ${side * 49} 72Q${side * 45} 82 ${side * 48} 92`;
  return path(outer, 'none', 5, HAIR_SHINE) + path(inner, 'none', 4, HAIR_SHINE);
});
const neck =
  path('M-15 44V84Q-22 98 -58 106L-50 134H50L58 106Q22 98 15 84V44Z', SKIN, 7) +
  path('M-13 74Q0 83 13 73', 'none', 6, SHADE);
const collarbones = path('M-34 110Q-20 106 -9 113M34 110Q20 106 9 113', 'none', 3, SHADE);
const gown = (own: string) =>
  path('M-102 134Q-94 106 -56 102Q-40 124 0 124Q40 124 56 102Q94 106 102 134Z', own, 8);
const pearls = PEARLS.map(([x, y]) => dot(x, y, 5, PAPER, 3)).join('');
const earring = dot(47, 32, 8, GOLD, 5.5);
const face = path(
  'M-45 -30Q-49 10 -37 34Q-24 58 -11 66Q0 71 11 66Q24 58 37 34Q49 10 45 -30Q39 -66 0 -66Q-39 -66 -45 -30Z',
  SKIN,
  7.5,
);
const nose = path('M-3 6L-5 19M-5 23Q0 27 6 22', 'none', 3.5, '#c07a5e');
const beautySpot = dot(22, 40, 2.2);
const parting = path(
  'M16 -94Q-50 -94 -59 -34Q-62 -2 -53 22Q-52 -18 -30 -36Q4 -50 17 -72Q25 -52 39 -40Q52 -26 53 22Q62 -2 59 -34Q54 -90 16 -94Z',
  HAIR,
  7,
);
const partingShine = path('M0 -80Q-34 -72 -48 -36M32 -74Q46 -62 51 -36', 'none', 5, HAIR_SHINE);
const tiara =
  path('M-40 -86L-45 -108L-24 -101L0 -121L24 -101L45 -108L40 -86Q0 -102 -40 -86Z', GOLD, 6) +
  dot(0, -105, 5, LIP, 3.5) +
  both((side) => dot(side * 27, -95, 3, PAPER));
const crateClasp =
  path('M-11 113H11V134H-11Z', GOLD, 5) + path('M-11 113L11 134M11 113L-11 134', 'none', 3.5);

function brow(side: Side, mood: Mood, lowered: number): string {
  const line =
    mood === 'cross'
      ? `M${side * 9} -21Q${side * 24} -26 ${side * 40} -31`
      : `M${side * 10} ${-23 - lowered}Q${side * 28} ${-36 - lowered} ${side * 42} ${-22 - lowered}`;
  return path(line, 'none', 4.5, '#6b3118');
}
function cheekAndEye(side: Side, mood: Mood): string {
  // How far her smile pushes the lids down, and the brows up.
  const lowered = mood === 'glad' ? 2 : 0;
  return (
    blush(side * 28, 23, 9, 6.5, '#f4867f', '.42') +
    brightEye(side, lowered, EYES) +
    brow(side, mood, lowered)
  );
}
function lips(mood: Mood): string {
  if (mood === 'glad') {
    const smile = path('M-15 34Q-6 31 0 33Q6 31 15 34Q10 49 0 49Q-10 49 -15 34Z', LIP, 3.5, LIP_LINE);
    const teeth = path('M-10 36.5Q0 38.5 10 36.5Q7 42 0 42Q-7 42 -10 36.5Z', PAPER, 0);
    return smile + teeth;
  }
  if (mood === 'cross') {
    const pout = path('M-11 43Q-5 33 0 36Q5 33 11 43Q0 48 -11 43Z', LIP, 3, LIP_LINE);
    return pout + path('M-10 42Q0 38 10 42', 'none', 2.5, LIP_LINE);
  }
  const smile = path('M-14 36Q-5 30 0 33.5Q5 30 14 36Q8 47 0 47Q-8 47 -14 36Z', LIP, 3, LIP_LINE);
  const shine = path('M-3 43H4', 'none', 2.5, '#ff9aa5');
  return smile + path('M-16 35Q0 42 16 35', 'none', 2.5, LIP_LINE) + shine;
}
const mouth = (mood: Mood) => `<g transform="translate(0 4)">${lips(mood)}</g>`;

/** The beauty of the valley: a long soft oval, bright almond eyes, a warm smile, long glossy waves under a tiara, and only one earring. The clasp of her gown is a little crate. */
export const duchess: Head = {
  near: [-98, -126, 196],
  draw: (own, mood) => [
    longHair,
    waves,
    neck,
    collarbones,
    gown(own),
    pearls,
    earring,
    face,
    both((side) => cheekAndEye(side, mood)),
    nose,
    beautySpot,
    mouth(mood),
    parting,
    partingShine,
    tiara,
    crateClasp,
  ],
};
