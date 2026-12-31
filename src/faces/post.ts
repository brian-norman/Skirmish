// The Postmaster's portrait.
import type { Mood } from '../campaign/state.ts';
import { dot, GOLD, INK, PAPER, path } from './drawing.ts';
import type { Head } from './drawing.ts';

const SKIN = '#8d5b3c';
const HAIR = '#d9d5cb';
/** How far a mood slants the brows, down towards the nose. */
const SLANT: Record<Mood, number> = { calm: 0, glad: -5, cross: 5 };

const lens = (x: number) =>
  path(`M${x - 19} 2H${x + 19}Q${x + 19} 24 ${x} 24Q${x - 19} 24 ${x - 19} 2Z`, PAPER, 6);

const coat = (own: string) => path('M-100 134V122Q-94 98 -48 94H48Q94 98 100 122V134Z', own);
const collar = path('M-18 94L0 114L18 94Z', PAPER, 7);
const bagStrap = path('M-78 98L62 136', 'none', 15) + path('M-78 98L62 136', 'none', 5, GOLD);
const ears = path('M-52 -14H-60Q-70 -12 -69 2Q-68 16 -54 16M52 -14H60Q70 -12 69 2Q68 16 54 16', SKIN);
const face = path('M-52 -64H52V68Q52 98 22 98H-22Q-52 98 -52 68Z', SKIN);
const sideburns = path('M-52 -46H-38V-18L-52 -8ZM52 -46H38V-18L52 -8Z', HAIR, 6);
const glasses = lens(-23) + lens(23) + path('M-4 6Q0 2 4 6', 'none', 5);
const nose = path('M-3 8L-9 44H7', 'none', 7);
const cap = (own: string) => path('M-58 -52V-82Q-58 -112 0 -112Q58 -112 58 -82V-52Z', own);
const capPeak = path('M-66 -52H66', 'none', 14);
const letterBadge = path('M-17 -92H17V-68H-17Z', GOLD, 6) + path('M-17 -92L0 -79L17 -92', 'none', 5);

function eyes(mood: Mood): string {
  const y = mood === 'glad' ? 9 : 11;
  return dot(-23, y, 5) + dot(23, y, 5);
}
const brows = (slant: number) =>
  path(`M-40 ${-18 - slant}L-12 ${-18 + slant}M40 ${-18 - slant}L12 ${-18 + slant}`, 'none', 9, HAIR);
function mouth(mood: Mood): string {
  if (mood === 'glad') {
    const slot = path('M-32 60H32V72H-32Z', INK, 7);
    const letter = path('M-20 50H18V68H-20Z', PAPER, 5) + path('M-20 50L-1 60L18 50', 'none', 4);
    return slot + letter;
  }
  if (mood === 'cross') return path('M-26 64H26V70H-26Z', INK, 7);
  return path('M-30 62H30V72H-30Z', INK, 7);
}

/** A letter box: straight up and down with a round top, half-moon glasses, and a mouth that is a slot. When pleased there is something in it. */
export const post: Head = {
  near: [-104, -114, 208],
  draw: (own, mood) => [
    coat(own),
    collar,
    bagStrap,
    ears,
    face,
    sideburns,
    glasses,
    eyes(mood),
    brows(SLANT[mood]),
    nose,
    mouth(mood),
    cap(own),
    capPeak,
    letterBadge,
  ],
};
