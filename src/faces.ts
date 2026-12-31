// Portraits of the campaign's characters, in the style of the map: flat colours, one thick ink line, and a simple shape each
// (the Magpie is a triangle, the Mason a square, the Beekeeper a dome, the Major a wide hat over a moustache, the Duchess an oval in long waves under a tiara, the Postmaster a letter box).
// They know each other, and it shows: the twins share a nose, and the Magpie and the Duchess a pair of earrings. Middle of the face is 0, 0. Faces.svg(id, colour, mood).
import type { CharacterId, Mood } from './campaign/state.ts';

/** Which half of a face something is on: -1 for the left and 1 for the right, as seen. */
type Side = -1 | 1;
/** A portrait. */
interface Head {
  /** The square that is shown at small sizes: its left and top edge, and its width. */
  near: [left: number, top: number, width: number];
  /** The picture as pieces of SVG. `own` is the colour of whatever is theirs, such as a hat. */
  draw(own: string, mood: Mood): string;
}

const INK = '#1d1d1b';
const PAPER = '#ffffff';
const GOLD = '#f5b50a';
const path = (d: string, fill = 'none', w = 9, line = INK) =>
  `<path d="${d}" fill="${fill}" stroke="${w ? line : 'none'}" stroke-width="${w}"/>`;
const dot = (x: number, y: number, r: number, fill = INK, w = 0) =>
  `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${w ? INK : 'none'}" stroke-width="${w}"/>`;

// What the twins have: bright eyes with a coloured iris under one bold lid, and lips. k is -1 for the eye on the left and 1 for the right, low how far the lid has come down, lash how long.
const both = (f: (k: Side) => string) => f(-1) + f(1);
const eye = (k: Side, x: number, y: number, iris: string, low = 0, lash = 0) =>
  path(
    `M${k * (x - 14)} ${y + 2}Q${k * x} ${y - 14 + low} ${k * (x + 15)} ${y - 1}Q${k * (x + 1)} ${y + 12} ${k * (x - 14)} ${y + 2}Z`,
    PAPER,
    0,
  ) +
  dot(k * x, y - 0.5, 7, iris) +
  dot(k * x, y - 0.5, 3.6) +
  dot(k * x + 2.5, y - 3.5, 2.1, PAPER) +
  path(
    `M${k * (x - 14)} ${y + 2}Q${k * x} ${y - 15 + low} ${k * (x + 15)} ${y - 1}${lash ? `l${k * lash} ${-lash * 0.9}M${k * (x + 8)} ${y - 6 + low / 2}l${k * lash * 0.7} ${-lash}` : ''}`,
    'none',
    5.5,
  );
// Bigger and brighter ones, for the Magpie and the Duchess. d: how far the lid comes down in a smile.
const gaze = (k: Side, d: number, iris: string, light: string, fold: string) =>
  path(
    `M${k * 8} 3Q${k * 13} -12 ${k * 25} -12Q${k * 35} -11 ${k * 41} -4Q${k * 33} 9 ${k * 22} 9Q${k * 13} 9 ${k * 8} 3Z`,
    PAPER,
    0,
  ) +
  dot(k * 24, -2, 8.6, iris) +
  dot(k * 24, 1, 5.2, light) +
  dot(k * 24, -2, 4.2) +
  dot(k * 24 + 3.2, -5.5, 2.6, PAPER) +
  path(
    `M${k * 8} ${3 + d / 2}Q${k * 13} ${-12 + d} ${k * 25} ${-12 + d}Q${k * 35} ${-11 + d} ${k * 41} -4L${k * 49} -11M${k * 35} ${-9 + d}L${k * 42} -17`,
    'none',
    5,
  ) +
  path(`M${k * 15} -17Q${k * 25} -21 ${k * 35} -16`, 'none', 2.5, fold);
const brow = (k: Side, x: number, y: number, mood: Mood, w: number, c?: string) =>
  path(
    mood === 'cross'
      ? `M${k * (x - 15)} ${y + 7}L${k * (x + 16)} ${y - 5}`
      : `M${k * (x - 15)} ${y}Q${k * (x + 2)} ${y - (mood === 'glad' ? 15 : 10)} ${k * (x + 17)} ${y + 1}`,
    'none',
    w,
    c,
  );
const mouth = (y: number, w: number, mood: Mood, lip: string) =>
  mood === 'glad'
    ? path(
        `M${-w} ${y - 4}Q0 ${y + 3} ${w} ${y - 4}Q${w * 0.7} ${y + 15} 0 ${y + 15}Q${-w * 0.7} ${y + 15} ${-w} ${y - 4}Z`,
        PAPER,
        5.5,
      )
    : (mood === 'cross'
        ? path(`M${1 - w} ${y + 5}Q0 ${y - 5} ${w - 1} ${y + 5}`, 'none', 6)
        : path(`M${1 - w} ${y - 1}Q0 ${y + 8} ${w} ${y - 4}`, 'none', 6)) +
      path(`M-7 ${y + 11}Q0 ${y + 14} 7 ${y + 11}`, 'none', 4.5, lip);
const NOSE = 'M-7 3Q-8 11 -13 17Q-12 26 0 25Q12 26 13 17Q8 11 7 3'; // the twins'

const HEADS: Record<CharacterId, Head> = {
  // All points: a choppy crop nobody has combed, with one white feather of a lock in it, freckles, an eyebrow that is always up, a crooked grin, a turned-up collar, and somebody else's earring.
  magpie: {
    near: [-96, -128, 192],
    draw(own, mood) {
      const skin = '#f6d0b3';
      const shade = '#d9977a';
      const sheen = '#4a5590';
      const lip = '#d9596a';
      const rim = '#8a2f3f';
      const cross = mood === 'cross';
      const glad = mood === 'glad';
      const d = glad ? 2 : 1;
      return (
        path(
          'M-60 30Q-71 -8 -67 -44Q-78 -48 -86 -62Q-70 -62 -62 -74Q-62 -94 -76 -110Q-50 -110 -36 -101Q-26 -122 -8 -134Q-7 -120 2 -110Q18 -124 42 -124Q34 -114 36 -104Q58 -106 78 -92Q66 -88 65 -76Q78 -66 88 -46Q76 -49 68 -43Q71 -8 60 30Q52 26 46 14H-46Q-52 26 -60 30Z',
          INK,
          7,
        ) +
        path('M-15 50V92L0 112L15 92V50Z', skin, 7) +
        path('M-12 74Q0 83 13 72', 'none', 5, shade) +
        path('M-34 104L0 128L34 104V134H-34Z', PAPER, 6) +
        path(
          'M-104 134Q-98 112 -60 102L-46 74L-20 100L-6 134ZM104 134Q98 112 60 102L46 74L20 100L6 134Z',
          own,
          8,
        ) +
        path('M-46 78L-40 104L-24 112M46 78L40 104L24 112', 'none', 5) +
        path('M-15 88Q0 97 15 88', 'none', 7) +
        dot(-47, 34, 8, GOLD, 5.5) +
        path('M-45 -58V4Q-42 28 -29 46Q-13 66 0 67Q13 66 29 46Q42 28 45 4V-58Z', skin, 7.5) +
        both(
          (k) =>
            `<ellipse cx="${k * 28}" cy="23" rx="10" ry="6" fill="#ee7f6d" opacity=".4"/>` +
            gaze(k, d, '#c07a10', '#f2b63a', shade) +
            [
              [18, 18],
              [25, 22],
              [32, 17],
            ]
              .map(([x, y]) => dot(k * x, y, 1.7, '#b86f4c'))
              .join(''),
        ) +
        (cross
          ? path('M-39 -28L-11 -20M39 -28L11 -20', 'none', 5.5)
          : path('M-40 -22Q-26 -30 -11 -24M11 -28Q27 -41 42 -25', 'none', 5.5)) +
        path('M-5 20Q0 25 6 19', 'none', 3.8, '#bd7355') +
        (glad
          ? path('M-15 40Q4 44 22 32Q21 54 5 56Q-10 55 -15 40Z', lip, 3.5, rim) +
            path('M-11 42.5Q4 46 19 36Q17 45 5 47Q-6 48 -11 42.5Z', PAPER, 0)
          : cross
            ? path('M-11 47Q-3 38 1 41Q6 37 13 45Q2 51 -11 47Z', lip, 3, rim)
            : path('M-13 41Q-3 37 2 40Q9 37 19 33Q14 51 3 51Q-8 50 -13 41Z', lip, 3, rim) +
              path('M-15 40Q4 47 21 32', 'none', 2.8, rim)) +
        path(
          'M-51 20Q-58 -50 -22 -78H30Q58 -56 51 20Q50 -14 44 -34L37 -54Q35 -42 26 -33Q23 -46 11 -58Q0 -40 -21 -33Q-15 -45 -17 -56Q-36 -42 -44 -24Q-49 -6 -51 20Z',
          INK,
          5,
        ) +
        path('M4 -112Q36 -84 26 -44Q21 -54 13 -61Q17 -84 4 -112Z', PAPER, 0) +
        path('M-50 -62Q-44 -76 -30 -84M-28 -58Q-18 -72 -6 -76M46 -74Q54 -62 55 -46', 'none', 4.5, sheen)
      );
    },
  },
  // All blocks: a square jaw, a short beard laid in courses, a flat cap, level eyes, a pencil behind the ear.
  mason: {
    near: [-92, -104, 184],
    draw(own, mood) {
      const skin = '#b5764f';
      const stone = '#e7e3d8';
      const line = '#a9a496';
      return (
        path('M-106 134V124Q-102 104 -66 100H66Q102 104 106 124V134Z', '#5f6670') +
        path('M-26 76V104Q0 122 26 104V76Z', skin, 8) +
        both((k) =>
          path(`M${k * 56} -14H${k * 66}Q${k * 75} -12 ${k * 74} 0Q${k * 72} 14 ${k * 58} 14`, skin, 8),
        ) +
        path('M-56 -60V44L-38 82Q-32 90 -20 90H20Q32 90 38 82L56 44V-60Z', skin) +
        path(
          'M-56 4Q-50 30 -34 34Q-16 28 0 34Q16 28 34 34Q50 30 56 4V48L40 86Q34 96 20 96H-20Q-34 96 -40 86L-56 48Z',
          stone,
        ) +
        path(
          'M-51 44H-28M28 44H51M-44 68H44M-38 38V44M38 38V44M-22 68V91M22 68V91M0 74V68',
          'none',
          4.5,
          line,
        ) +
        mouth(50, 19, mood, '#a5523f') +
        path(NOSE, skin, 5.5) +
        both((k) => eye(k, 29, -8, '#7a5a1e', 4)) +
        both((k) => brow(k, 29, -26, mood, 11, stone)) +
        path('M-64 -48Q-76 -104 -24 -106H28Q78 -106 66 -48Z', own) +
        path('M-52 -72Q-46 -92 -22 -92', 'none', 5, PAPER) +
        path('M-80 -47H66', 'none', 12) +
        `<g transform="translate(76 -30) rotate(24)">${path('M-7 -34H7V20L0 34L-7 20Z', GOLD, 7)}${path('M-3 27L0 34L3 27Z', INK, 3)}</g>`
      );
    },
  },
  // A dome: a wide straw hat with the veil thrown back, soft curls, freckles and long lashes, with the Mason's nose. One of the bees is always about.
  bees: {
    near: [-100, -112, 200],
    draw(own, mood) {
      const skin = '#b5764f';
      const straw = '#ecd9a0';
      const mesh = '#c9c5ba';
      const hair = '#4a2a1c';
      const shine = '#7d4c30';
      return (
        path('M-86 -38Q-106 50 -84 112H84Q106 50 86 -38Z', '#efece2') +
        path('M-94 -4H94M-96 32H96M-94 68H94', 'none', 4, mesh) +
        both(
          (k) =>
            path(
              `M${k * 40} -46Q${k * 78} -36 ${k * 68} -8Q${k * 84} 10 ${k * 70} 30Q${k * 82} 52 ${k * 64} 68Q${k * 48} 78 ${k * 38} 60Z`,
              hair,
              8,
            ) + path(`M${k * 60} -14Q${k * 68} 4 ${k * 58} 20Q${k * 68} 38 ${k * 58} 54`, 'none', 5, shine),
        ) +
        path('M-104 134V124Q-98 98 -44 94H44Q98 98 104 124V134Z', own) +
        path('M-18 62V94Q0 112 18 94V62Z', skin, 7) +
        path('M-48 -44V16Q-46 44 -26 64Q0 84 26 64Q46 44 48 16V-44Z', skin) +
        path('M-50 -14Q-46 -44 -10 -50H10Q46 -44 50 -14L52 -52H-52Z', hair, 6) +
        both((k) => eye(k, 25, 0, '#7a5a1e', mood === 'cross' ? 2 : 5, 7)) +
        both((k) => brow(k, 25, -19, mood, 6, hair)) +
        both(
          (k) =>
            `<circle cx="${k * 32}" cy="23" r="9" fill="#d9654f" opacity=".45"/>` +
            dot(k * 27, 20, 1.8, '#7d4527') +
            dot(k * 34, 24, 1.8, '#7d4527') +
            dot(k * 26, 27, 1.8, '#7d4527'),
        ) +
        path(NOSE, skin, 5.5) +
        mouth(45, 18, mood, '#a5443c') +
        path('M-54 -50Q-52 -120 0 -120Q52 -120 54 -50Z', straw) +
        path('M-55 -56Q0 -78 55 -56L54 -80Q0 -100 -54 -80Z', own, 7) +
        path('M-104 -40Q0 -84 104 -40Q0 -26 -104 -40Z', straw) +
        `<g transform="translate(66 -88) rotate(-18)">${path('M-4 -8Q-18 -32 -2 -30Q8 -28 4 -8M4 -8Q14 -34 22 -24Q26 -14 8 -6', PAPER, 5)}<ellipse cx="0" cy="2" rx="17" ry="12" fill="${GOLD}" stroke="${INK}" stroke-width="6"/>${path('M-3 -9V13M6 -8V12', 'none', 5)}</g>`
      );
    },
  },
  // Wide: a hat worn sideways, a moustache with opinions, and three medals of which one is missing.
  major: {
    near: [-104, -118, 208],
    draw(own, mood) {
      const skin = '#eeb193';
      const hair = '#f1efe8';
      const up = { calm: 0, glad: -10, cross: 8 }[mood];
      return (
        path('M-108 134V116Q-100 92 -60 92H60Q100 92 108 116V134Z', own) +
        path('M-24 92L0 116L24 92', PAPER, 8) +
        dot(-82, 116, 9, GOLD, 6) +
        dot(-56, 116, 9, GOLD, 6) +
        `<circle cx="-32" cy="118" r="8" fill="none" stroke="${INK}" stroke-width="4" stroke-dasharray="4 7"/>` +
        path('M-62 -54H62L70 40Q66 96 0 96Q-66 96 -70 40Z', skin) +
        dot(-28, -10, 7) +
        dot(30, -10, 7) +
        `<circle cx="30" cy="-10" r="20" fill="none" stroke="${INK}" stroke-width="6"/>` +
        path('M48 0Q62 30 56 70', 'none', 4) +
        path(
          `M-52 ${-26 - up}Q-32 ${-44 + up} -12 ${-28 + up}M52 ${-34 - up}Q32 ${-52 + up} 14 ${-36 + up}`,
          'none',
          18,
        ) +
        path(
          `M-52 ${-26 - up}Q-32 ${-44 + up} -12 ${-28 + up}M52 ${-34 - up}Q32 ${-52 + up} 14 ${-36 + up}`,
          'none',
          8,
          hair,
        ) +
        (mood === 'glad'
          ? path('M-24 56H24Q20 82 0 82Q-20 82 -24 56Z', PAPER, 7)
          : mood === 'cross'
            ? path('M-18 82Q0 60 18 82Z', '#7c2f2b', 7)
            : path('M-12 78H12', 'none', 7)) +
        path(
          `M0 34Q-24 30 -44 44Q-70 60 -96 ${34 + up}Q-92 82 -48 76Q-14 72 0 56Q14 72 48 76Q92 82 96 ${34 + up}Q70 60 44 44Q24 30 0 34Z`,
          hair,
        ) +
        path('M-16 6Q-24 38 0 38Q24 38 16 6', '#e08a72', 8) +
        path('M-104 -34Q-84 -76 -44 -92Q0 -142 44 -92Q84 -76 104 -34Q50 -62 0 -60Q-50 -62 -104 -34Z', own) +
        path('M-82 -58Q-40 -82 0 -82Q40 -82 82 -58', 'none', 6, GOLD) +
        dot(0, -98, 13, PAPER, 7) +
        dot(0, -98, 4)
      );
    },
  },
  // A letter box: straight up and down with a round top, half-moon glasses, and a mouth that is a slot. When pleased there is something in it.
  post: {
    near: [-104, -114, 208],
    draw(own, mood) {
      const skin = '#8d5b3c';
      const hair = '#d9d5cb';
      const brow = { calm: 0, glad: -5, cross: 5 }[mood];
      const lens = (x: number) =>
        path(`M${x - 19} 2H${x + 19}Q${x + 19} 24 ${x} 24Q${x - 19} 24 ${x - 19} 2Z`, PAPER, 6);
      return (
        path('M-100 134V122Q-94 98 -48 94H48Q94 98 100 122V134Z', own) +
        path('M-18 94L0 114L18 94Z', PAPER, 7) +
        path('M-78 98L62 136', 'none', 15) +
        path('M-78 98L62 136', 'none', 5, GOLD) +
        path('M-52 -14H-60Q-70 -12 -69 2Q-68 16 -54 16M52 -14H60Q70 -12 69 2Q68 16 54 16', skin) +
        path('M-52 -64H52V68Q52 98 22 98H-22Q-52 98 -52 68Z', skin) +
        path('M-52 -46H-38V-18L-52 -8ZM52 -46H38V-18L52 -8Z', hair, 6) +
        lens(-23) +
        lens(23) +
        path('M-4 6Q0 2 4 6', 'none', 5) +
        dot(-23, mood === 'glad' ? 9 : 11, 5) +
        dot(23, mood === 'glad' ? 9 : 11, 5) +
        path(`M-40 ${-18 - brow}L-12 ${-18 + brow}M40 ${-18 - brow}L12 ${-18 + brow}`, 'none', 9, hair) +
        path('M-3 8L-9 44H7', 'none', 7) +
        (mood === 'glad'
          ? path('M-32 60H32V72H-32Z', INK, 7) +
            path('M-20 50H18V68H-20Z', PAPER, 5) +
            path('M-20 50L-1 60L18 50', 'none', 4)
          : mood === 'cross'
            ? path('M-26 64H26V70H-26Z', INK, 7)
            : path('M-30 62H30V72H-30Z', INK, 7)) +
        path('M-58 -52V-82Q-58 -112 0 -112Q58 -112 58 -82V-52Z', own) +
        path('M-66 -52H66', 'none', 14) +
        path('M-17 -92H17V-68H-17Z', GOLD, 6) +
        path('M-17 -92L0 -79L17 -92', 'none', 5)
      );
    },
  },
  // The beauty of the valley: a long soft oval, bright almond eyes, a warm smile, long glossy waves under a tiara, and only one earring. The clasp of her gown is a little crate.
  duchess: {
    near: [-98, -126, 196],
    draw(own, mood) {
      const skin = '#fbe0cd';
      const shade = '#e2a78c';
      const hair = '#8f4526';
      const shine = '#c97a45';
      const lip = '#e0405a';
      const rim = '#8e2138';
      const cross = mood === 'cross';
      const glad = mood === 'glad';
      const d = glad ? 2 : 0;
      return (
        path(
          'M0 -114Q58 -114 69 -62Q75 -34 65 -12Q57 8 75 28Q91 48 77 70Q69 84 81 100Q62 120 41 104Q30 96 16 92H-16Q-30 96 -41 104Q-62 120 -81 100Q-69 84 -77 70Q-91 48 -75 28Q-57 8 -65 -12Q-75 -34 -69 -62Q-58 -114 0 -114Z',
          hair,
        ) +
        both(
          (k) =>
            path(
              `M${k * 58} -22Q${k * 48} 8 ${k * 63} 30Q${k * 76} 50 ${k * 62} 72Q${k * 57} 84 ${k * 63} 96`,
              'none',
              5,
              shine,
            ) + path(`M${k * 48} 34Q${k * 58} 54 ${k * 49} 72Q${k * 45} 82 ${k * 48} 92`, 'none', 4, shine),
        ) +
        path('M-15 44V84Q-22 98 -58 106L-50 134H50L58 106Q22 98 15 84V44Z', skin, 7) +
        path('M-13 74Q0 83 13 73', 'none', 6, shade) +
        path('M-34 110Q-20 106 -9 113M34 110Q20 106 9 113', 'none', 3, shade) +
        path('M-102 134Q-94 106 -56 102Q-40 124 0 124Q40 124 56 102Q94 106 102 134Z', own, 8) +
        [
          [-25, 92],
          [-17, 99],
          [-9, 104],
          [0, 106],
          [9, 104],
          [17, 99],
          [25, 92],
        ]
          .map(([x, y]) => dot(x, y, 5, PAPER, 3))
          .join('') +
        dot(47, 32, 8, GOLD, 5.5) +
        path(
          'M-45 -30Q-49 10 -37 34Q-24 58 -11 66Q0 71 11 66Q24 58 37 34Q49 10 45 -30Q39 -66 0 -66Q-39 -66 -45 -30Z',
          skin,
          7.5,
        ) +
        both(
          (k) =>
            `<ellipse cx="${k * 28}" cy="23" rx="9" ry="6.5" fill="#f4867f" opacity=".42"/>` +
            gaze(k, d, '#1f7d74', '#4fc0ae', shade) +
            path(
              cross
                ? `M${k * 9} -21Q${k * 24} -26 ${k * 40} -31`
                : `M${k * 10} ${-23 - d}Q${k * 28} ${-36 - d} ${k * 42} ${-22 - d}`,
              'none',
              4.5,
              '#6b3118',
            ),
        ) +
        path('M-3 6L-5 19M-5 23Q0 27 6 22', 'none', 3.5, '#c07a5e') +
        dot(22, 40, 2.2) +
        `<g transform="translate(0 4)">${glad ? path('M-15 34Q-6 31 0 33Q6 31 15 34Q10 49 0 49Q-10 49 -15 34Z', lip, 3.5, rim) + path('M-10 36.5Q0 38.5 10 36.5Q7 42 0 42Q-7 42 -10 36.5Z', PAPER, 0) : path(cross ? 'M-11 43Q-5 33 0 36Q5 33 11 43Q0 48 -11 43Z' : 'M-14 36Q-5 30 0 33.5Q5 30 14 36Q8 47 0 47Q-8 47 -14 36Z', lip, 3, rim) + path(cross ? 'M-10 42Q0 38 10 42' : 'M-16 35Q0 42 16 35', 'none', 2.5, rim) + (cross ? '' : path('M-3 43H4', 'none', 2.5, '#ff9aa5'))}</g>` +
        path(
          'M16 -94Q-50 -94 -59 -34Q-62 -2 -53 22Q-52 -18 -30 -36Q4 -50 17 -72Q25 -52 39 -40Q52 -26 53 22Q62 -2 59 -34Q54 -90 16 -94Z',
          hair,
          7,
        ) +
        path('M0 -80Q-34 -72 -48 -36M32 -74Q46 -62 51 -36', 'none', 5, shine) +
        path('M-40 -86L-45 -108L-24 -101L0 -121L24 -101L45 -108L40 -86Q0 -102 -40 -86Z', GOLD, 6) +
        dot(0, -105, 5, lip, 3.5) +
        both((k) => dot(k * 27, -95, 3, PAPER)) +
        path('M-11 113H11V134H-11Z', GOLD, 5) +
        path('M-11 113L11 134M11 113L-11 134', 'none', 3.5)
      );
    },
  },
};
const cache: Record<string, string> = {};
/** The portrait of a character as an SVG element, wearing the colour `own`. */
function svg(id: CharacterId, own = '#888888', mood: Mood = 'calm', near = false): string {
  // near: cropped square, for small sizes
  const H = HEADS[id];
  const [x, y, w] = H.near;
  return (cache[id + own + mood + near] ||=
    `<svg viewBox="${near ? [x, y, w, w].join(' ') : '-112 -150 224 280'}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${H.draw(own, mood)}</svg>`);
}
export { svg };
