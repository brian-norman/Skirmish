// The Major's portrait.
import type { Mood } from '../campaign/state.ts';
import { dot, GOLD, PAPER, path, ring } from './drawing.ts';
import type { Head } from './drawing.ts';

const SKIN = '#eeb193';
const HAIR = '#f1efe8';
/** How far a mood pulls down the ends of the moustache and the inner ends of the brows, and lifts the outer ends of these. */
const DROOP: Record<Mood, number> = { calm: 0, glad: -10, cross: 8 };

const coat = (own: string) => path('M-108 134V116Q-100 92 -60 92H60Q100 92 108 116V134Z', own);
const collar = path('M-24 92L0 116L24 92', PAPER, 8);
const twoMedals = dot(-82, 116, 9, GOLD, 6) + dot(-56, 116, 9, GOLD, 6);
const missingMedal = ring(-32, 118, 8, 4, '4 7');
const face = path('M-62 -54H62L70 40Q66 96 0 96Q-66 96 -70 40Z', SKIN);
const eyes = dot(-28, -10, 7) + dot(30, -10, 7);
const monocle = ring(30, -10, 20, 6) + path('M48 0Q62 30 56 70', 'none', 4);
const nose = path('M-16 6Q-24 38 0 38Q24 38 16 6', '#e08a72', 8);
const hat = (own: string) =>
  path('M-104 -34Q-84 -76 -44 -92Q0 -142 44 -92Q84 -76 104 -34Q50 -62 0 -60Q-50 -62 -104 -34Z', own);
const braid = path('M-82 -58Q-40 -82 0 -82Q40 -82 82 -58', 'none', 6, GOLD);
const cockade = dot(0, -98, 13, PAPER, 7) + dot(0, -98, 4);

// White hair with an outline: a wide line in ink under a narrower one.
function brows(droop: number): string {
  const lines = `M-52 ${-26 - droop}Q-32 ${-44 + droop} -12 ${-28 + droop}M52 ${-34 - droop}Q32 ${-52 + droop} 14 ${-36 + droop}`;
  return path(lines, 'none', 18) + path(lines, 'none', 8, HAIR);
}
function mouth(mood: Mood): string {
  if (mood === 'glad') return path('M-24 56H24Q20 82 0 82Q-20 82 -24 56Z', PAPER, 7);
  if (mood === 'cross') return path('M-18 82Q0 60 18 82Z', '#7c2f2b', 7);
  return path('M-12 78H12', 'none', 7);
}
const moustache = (droop: number) =>
  path(
    `M0 34Q-24 30 -44 44Q-70 60 -96 ${34 + droop}Q-92 82 -48 76Q-14 72 0 56Q14 72 48 76Q92 82 96 ${34 + droop}Q70 60 44 44Q24 30 0 34Z`,
    HAIR,
  );

/** Wide: a hat worn sideways, a moustache with opinions, and three medals of which one is missing. */
export const major: Head = {
  near: [-104, -118, 208],
  draw(own, mood) {
    const droop = DROOP[mood];
    return [
      coat(own),
      collar,
      twoMedals,
      missingMedal,
      face,
      eyes,
      monocle,
      brows(droop),
      mouth(mood),
      moustache(droop),
      nose,
      hat(own),
      braid,
      cockade,
    ];
  },
};
