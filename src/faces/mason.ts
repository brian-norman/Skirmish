// The Mason's portrait.
import { both, GOLD, INK, PAPER, path, placed } from './drawing.ts';
import type { Head } from './drawing.ts';
import { twinBrow, twinEye, twinMouth, TWINS_NOSE, TWINS_SKIN } from './features.ts';

/** The beard and the brows, the colour of what he builds with. */
const STONE = '#e7e3d8';
const MORTAR = '#a9a496';

const coat = path('M-106 134V124Q-102 104 -66 100H66Q102 104 106 124V134Z', '#5f6670');
const neck = path('M-26 76V104Q0 122 26 104V76Z', TWINS_SKIN, 8);
const ears = both((side) =>
  path(
    `M${side * 56} -14H${side * 66}Q${side * 75} -12 ${side * 74} 0Q${side * 72} 14 ${side * 58} 14`,
    TWINS_SKIN,
    8,
  ),
);
const face = path('M-56 -60V44L-38 82Q-32 90 -20 90H20Q32 90 38 82L56 44V-60Z', TWINS_SKIN);
const beard = path(
  'M-56 4Q-50 30 -34 34Q-16 28 0 34Q16 28 34 34Q50 30 56 4V48L40 86Q34 96 20 96H-20Q-34 96 -40 86L-56 48Z',
  STONE,
);
const courses = path(
  'M-51 44H-28M28 44H51M-44 68H44M-38 38V44M38 38V44M-22 68V91M22 68V91M0 74V68',
  'none',
  4.5,
  MORTAR,
);
const nose = path(TWINS_NOSE, TWINS_SKIN, 5.5);
const eyes = both((side) => twinEye(side, 29, -8, '#7a5a1e', 4));
const cap = (own: string) => path('M-64 -48Q-76 -104 -24 -106H28Q78 -106 66 -48Z', own);
const capShine = path('M-52 -72Q-46 -92 -22 -92', 'none', 5, PAPER);
const capPeak = path('M-80 -47H66', 'none', 12);
const pencil = placed(
  76,
  -30,
  24,
  path('M-7 -34H7V20L0 34L-7 20Z', GOLD, 7),
  path('M-3 27L0 34L3 27Z', INK, 3),
);

/** All blocks: a square jaw, a short beard laid in courses, a flat cap, level eyes, a pencil behind the ear. */
export const mason: Head = {
  near: [-92, -104, 184],
  draw: (own, mood) => [
    coat,
    neck,
    ears,
    face,
    beard,
    courses,
    twinMouth(50, 19, mood, '#a5523f'),
    nose,
    eyes,
    both((side) => twinBrow(side, 29, -26, mood, 11, STONE)),
    cap(own),
    capShine,
    capPeak,
    pencil,
  ],
};
