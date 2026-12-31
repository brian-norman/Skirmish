// The Beekeeper's portrait.
import type { Mood } from '../campaign/state.ts';
import { both, dot, GOLD, INK, PAPER, path, placed } from './drawing.ts';
import type { Head, Side } from './drawing.ts';
import { twinBrow, twinEye, twinMouth, TWINS_NOSE, TWINS_SKIN } from './features.ts';

const STRAW = '#ecd9a0';
const HAIR = '#4a2a1c';
const HAIR_SHINE = '#7d4c30';
const FRECKLE = '#7d4527';
const FRECKLES = [
  [27, 20],
  [34, 24],
  [26, 27],
];

const veil = path('M-86 -38Q-106 50 -84 112H84Q106 50 86 -38Z', '#efece2');
const mesh = path('M-94 -4H94M-96 32H96M-94 68H94', 'none', 4, '#c9c5ba');
const curls = both((side) => {
  const lock = `M${side * 40} -46Q${side * 78} -36 ${side * 68} -8Q${side * 84} 10 ${side * 70} 30Q${side * 82} 52 ${side * 64} 68Q${side * 48} 78 ${side * 38} 60Z`;
  const shine = `M${side * 60} -14Q${side * 68} 4 ${side * 58} 20Q${side * 68} 38 ${side * 58} 54`;
  return path(lock, HAIR, 8) + path(shine, 'none', 5, HAIR_SHINE);
});
const dress = (own: string) => path('M-104 134V124Q-98 98 -44 94H44Q98 98 104 124V134Z', own);
const neck = path('M-18 62V94Q0 112 18 94V62Z', TWINS_SKIN, 7);
const face = path('M-48 -44V16Q-46 44 -26 64Q0 84 26 64Q46 44 48 16V-44Z', TWINS_SKIN);
const fringe = path('M-50 -14Q-46 -44 -10 -50H10Q46 -44 50 -14L52 -52H-52Z', HAIR, 6);
const nose = path(TWINS_NOSE, TWINS_SKIN, 5.5);
const hatCrown = path('M-54 -50Q-52 -120 0 -120Q52 -120 54 -50Z', STRAW);
const hatBand = (own: string) => path('M-55 -56Q0 -78 55 -56L54 -80Q0 -100 -54 -80Z', own, 7);
const hatBrim = path('M-104 -40Q0 -84 104 -40Q0 -26 -104 -40Z', STRAW);
const bee = placed(
  66,
  -88,
  -18,
  path('M-4 -8Q-18 -32 -2 -30Q8 -28 4 -8M4 -8Q14 -34 22 -24Q26 -14 8 -6', PAPER, 5),
  `<ellipse cx="0" cy="2" rx="17" ry="12" fill="${GOLD}" stroke="${INK}" stroke-width="6"/>`,
  path('M-3 -9V13M6 -8V12', 'none', 5),
);

const eye = (side: Side, mood: Mood) => twinEye(side, 25, 0, '#7a5a1e', mood === 'cross' ? 2 : 5, 7);
function cheek(side: Side): string {
  const rosy = `<circle cx="${side * 32}" cy="23" r="9" fill="#d9654f" opacity=".45"/>`;
  return rosy + FRECKLES.map(([x, y]) => dot(side * x, y, 1.8, FRECKLE)).join('');
}

/** A dome: a wide straw hat with the veil thrown back, soft curls, freckles and long lashes, with the Mason's nose. One of the bees is always about. */
export const bees: Head = {
  near: [-100, -112, 200],
  draw: (own, mood) => [
    veil,
    mesh,
    curls,
    dress(own),
    neck,
    face,
    fringe,
    both((side) => eye(side, mood)),
    both((side) => twinBrow(side, 25, -19, mood, 6, HAIR)),
    both(cheek),
    nose,
    twinMouth(45, 18, mood, '#a5443c'),
    hatCrown,
    hatBand(own),
    hatBrim,
    bee,
  ],
};
