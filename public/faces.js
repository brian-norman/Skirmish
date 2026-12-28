'use strict';
// Portraits of the campaign's characters, in the style of the map: flat colours, one thick ink line, and a simple shape each
// (the Magpie is a triangle, the Mason a square, the Beekeeper a dome, the Major a wide hat over a moustache, the Duchess a tower, the Captain a ball, the Postmaster a letter box).
// They know each other, and it shows: the twins share a nose, and the Magpie and the Duchess a pair of earrings. Middle of the face is 0, 0. Faces.svg(id, colour, mood).
(root => {
const INK = '#1d1d1b', PAPER = '#ffffff', GOLD = '#f5b50a';
const path = (d, fill = 'none', w = 9, line = INK) => `<path d="${d}" fill="${fill}" stroke="${w ? line : 'none'}" stroke-width="${w}"/>`, dot = (x, y, r, fill = INK, w = 0) => `<circle cx="${x}" cy="${y}" r="${r}" fill="${fill}" stroke="${w ? INK : 'none'}" stroke-width="${w}"/>`;

const HEADS = {
  // All points: a crest with one white feather, a beak of a nose, an eyebrow that is always up, somebody else's earring.
  magpie: { near: [-92, -98, 184], draw(own, mood) {
    const skin = '#f6d3b8', lid = { calm: 0, glad: 5, cross: 2 }[mood];
    const eye = (x, k) => `<path d="M${x - 17} ${-10 + lid}H${x + 17}A17 ${17 - lid} 0 0 1 ${x - 17} ${-10 + lid}Z" fill="${PAPER}" stroke="${INK}" stroke-width="7"/>` + dot(x + 5 * k, -4 + lid * 0.6, 6);
    return path('M-92 134L-58 84L-22 104L0 92L22 104L58 84L92 134Z', own) + path('M-22 60V92L0 108L22 92V60Z', skin, 0)
      + dot(-60, 38, 10, GOLD, 7)
      + path('M-60 -74L-56 10Q-52 30 -38 48L-10 80Q0 90 10 80L38 48Q52 30 56 10L60 -74Z', skin)
      + path('M-66 6L-70 -48Q-68 -84 -34 -94L-44 -122L-2 -100L18 -140L34 -98L78 -124L62 -80Q70 -68 70 -48L66 6L56 -34Q50 -62 26 -64L0 -34L-26 -64Q-50 -62 -56 -34Z', INK) + path('M8 -92L20 -122L27 -88L16 -58Z', PAPER, 0)
      + eye(-27, 1) + eye(27, 1)
      + (mood === 'cross' ? path('M-45 -36L-15 -23M45 -36L15 -23', 'none', 9) : path('M-45 -23L-15 -24M14 -32Q30 -50 46 -36', 'none', 9))
      + path('M2 -4L-13 34L6 36', 'none', 7)
      + (mood === 'glad' ? path('M-16 50Q8 56 28 40Q24 66 4 66Q-10 64 -16 50Z', PAPER, 7) : mood === 'cross' ? path('M-13 60Q2 50 17 59', 'none', 8) : path('M-14 55Q8 60 25 44', 'none', 8));
  } },
  // All blocks: a beard laid in courses, a flat cap, level eyes, a pencil behind the ear.
  mason: { near: [-92, -98, 184], draw(own, mood) {
    const skin = '#b5764f', stone = '#e7e3d8', line = '#a9a496', b = { calm: 0, glad: -5, cross: 5 }[mood];
    return path('M-104 134V122Q-100 100 -70 98H70Q100 100 104 122V134Z', '#5f6670')
      + path('M-64 -14H-74Q-84 -14 -84 -2Q-84 14 -72 14H-64M64 -14H74Q84 -14 84 -2Q84 14 72 14H64', skin)
      + path('M-64 -60H64V40H-64Z', skin)
      + path('M-70 20H-34Q-24 20 -18 28H18Q24 20 34 20H70V94Q70 110 54 110H-54Q-70 110 -70 94Z', stone) + path('M-65 56H-22M22 56H65M-65 83H65M-44 25V52M44 25V52M-24 83V60M24 83V60M-46 87V105M0 87V105M46 87V105', 'none', 5, line)
      + (mood === 'glad' ? path('M-22 42H22V52Q22 64 10 64H-10Q-22 64 -22 52Z', PAPER, 7) : mood === 'cross' ? path('M-20 54Q0 46 20 54', 'none', 8) : path('M-20 51H20', 'none', 8))
      + path('M-15 -2V14Q-15 27 0 27Q15 27 15 14V-2', skin, 8)
      + dot(-35, -3, 7) + dot(35, -3, 7) + (mood === 'glad' ? path('M-47 8Q-35 14 -23 8M23 8Q35 14 47 8', 'none', 5) : '')
      + path(`M-50 ${-23 - b}L-22 ${-23 + b}M50 ${-23 - b}L22 ${-23 + b}`, 'none', 14, stone)
      + path('M-70 -46Q-82 -104 -26 -104H30Q82 -104 72 -46Z', own) + path('M-88 -46H72', 'none', 13)
      + `<g transform="translate(82 -26) rotate(24)">${path('M-7 -34H7V20L0 34L-7 20Z', GOLD, 7)}${path('M-3 27L0 34L3 27Z', INK, 3)}</g>`;
  } },
  // A dome: straw hat, veil, half asleep, with the Mason's nose. One of the bees is always about.
  bees: { near: [-100, -112, 200], draw(own, mood) {
    const skin = '#b5764f', straw = '#ecd9a0', mesh = '#c9c5ba', lid = { calm: 4, glad: 8, cross: 0 }[mood];
    const eye = x => path(`M${x - 15} ${-6 + lid}H${x + 15}A15 ${15 - lid} 0 0 1 ${x - 15} ${-6 + lid}Z`, PAPER, 7) + dot(x, -1 + lid * 0.7, 5);
    return path('M-88 -38Q-108 50 -84 112H84Q108 50 88 -38Z', '#efece2') + path('M-90 -4H90M-94 32H94M-93 68H93M-72 -34Q-88 50 -74 110M72 -34Q88 50 74 110', 'none', 4, mesh)
      + path('M-104 134V122Q-98 92 -58 92H58Q98 92 104 122V134Z', own)
      + path('M-58 -44V26Q-58 84 0 84Q58 84 58 26V-44Z', skin)
      + eye(-30) + eye(30) + (mood === 'cross' ? path('M-46 -26L-18 -16M46 -26L18 -16', 'none', 9) : path('M-46 -18Q-30 -28 -16 -20M46 -18Q30 -28 16 -20', 'none', 8))
      + path('M-15 -2V14Q-15 27 0 27Q15 27 15 14V-2', skin, 8)
      + (mood === 'glad' ? path('M-26 44Q0 54 26 44Q20 68 0 68Q-20 68 -26 44Z', PAPER, 7) : mood === 'cross' ? path('M-16 58Q0 48 16 58', 'none', 8) : path('M-18 50Q0 58 18 50', 'none', 8))
      + path('M-56 -50Q-54 -120 0 -120Q54 -120 56 -50Z', straw) + path('M-57 -56Q0 -78 57 -56L56 -80Q0 -100 -56 -80Z', own, 7) + path('M-104 -40Q0 -84 104 -40Q0 -22 -104 -40Z', straw)
      + `<g transform="translate(66 -88) rotate(-18)">${path('M-4 -8Q-18 -32 -2 -30Q8 -28 4 -8M4 -8Q14 -34 22 -24Q26 -14 8 -6', PAPER, 5)}<ellipse cx="0" cy="2" rx="17" ry="12" fill="${GOLD}" stroke="${INK}" stroke-width="6"/>${path('M-3 -9V13M6 -8V12', 'none', 5)}</g>`;
  } },
  // Wide: a hat worn sideways, a moustache with opinions, and three medals of which one is missing.
  major: { near: [-104, -118, 208], draw(own, mood) {
    const skin = '#eeb193', hair = '#f1efe8', up = { calm: 0, glad: -10, cross: 8 }[mood];
    return path('M-108 134V116Q-100 92 -60 92H60Q100 92 108 116V134Z', own) + path('M-24 92L0 116L24 92', PAPER, 8)
      + dot(-82, 116, 9, GOLD, 6) + dot(-56, 116, 9, GOLD, 6) + `<circle cx="-32" cy="118" r="8" fill="none" stroke="${INK}" stroke-width="4" stroke-dasharray="4 7"/>`
      + path('M-62 -54H62L70 40Q66 96 0 96Q-66 96 -70 40Z', skin)
      + dot(-28, -10, 7) + dot(30, -10, 7) + `<circle cx="30" cy="-10" r="20" fill="none" stroke="${INK}" stroke-width="6"/>` + path('M48 0Q62 30 56 70', 'none', 4)
      + path(`M-52 ${-26 - up}Q-32 ${-44 + up} -12 ${-28 + up}M52 ${-34 - up}Q32 ${-52 + up} 14 ${-36 + up}`, 'none', 18) + path(`M-52 ${-26 - up}Q-32 ${-44 + up} -12 ${-28 + up}M52 ${-34 - up}Q32 ${-52 + up} 14 ${-36 + up}`, 'none', 8, hair)
      + (mood === 'glad' ? path('M-24 56H24Q20 82 0 82Q-20 82 -24 56Z', PAPER, 7) : mood === 'cross' ? path('M-18 82Q0 60 18 82Z', '#7c2f2b', 7) : path('M-12 78H12', 'none', 7))
      + path(`M0 34Q-24 30 -44 44Q-70 60 -96 ${34 + up}Q-92 82 -48 76Q-14 72 0 56Q14 72 48 76Q92 82 96 ${34 + up}Q70 60 44 44Q24 30 0 34Z`, hair)
      + path('M-16 6Q-24 38 0 38Q24 38 16 6', '#e08a72', 8)
      + path('M-104 -34Q-84 -76 -44 -92Q0 -142 44 -92Q84 -76 104 -34Q50 -62 0 -60Q-50 -62 -104 -34Z', own) + path('M-82 -58Q-40 -82 0 -82Q40 -82 82 -58', 'none', 6, GOLD) + dot(0, -98, 13, PAPER, 7) + dot(0, -98, 4);
  } },
  // A ball in a storm hat, with two plaits. The patch is on whichever side the wind is: look again when the mood changes.
  captain: { near: [-108, -114, 214], draw(own, mood) {
    const skin = '#dc9f74', hair = '#b9502a', k = mood === 'glad' ? -1 : 1, plait = x => path(`M${x} 22Q${x * 1.32} 34 ${x * 1.16} 52Q${x * 0.9} 40 ${x} 22ZM${x * 1.14} 50Q${x * 1.42} 64 ${x * 1.2} 84Q${x * 0.94} 70 ${x * 1.14} 50Z`, hair, 7);
    return path('M-104 134V124Q-96 92 -52 86H52Q96 92 104 124V134Z', PAPER) + path('M-97 112H97M-103 128H103', 'none', 9, own) + path('M-104 134V124Q-96 92 -52 86H52Q96 92 104 124V134', 'none')
      + path('M0 -62Q70 -62 70 10Q70 86 0 86Q-70 86 -70 10Q-70 -62 0 -62Z', skin) + plait(-68) + plait(68)
      + path(`M${-68 * k} -30L${50 * k} 24`, 'none', 7) + path(`M${14 * k} -8Q${32 * k} -20 ${49 * k} -6Q${50 * k} 22 ${30 * k} 22Q${12 * k} 18 ${14 * k} -8Z`, INK, 5)
      + dot(-29 * k, 2, 15, PAPER, 7) + dot(-27 * k, 3 + (mood === 'glad' ? -2 : 0), 6) + (mood === 'cross' ? path(`M${-48 * k} -26L${-14 * k} -16`, 'none', 10, hair) : path(`M${-48 * k} -22Q${-30 * k} -34 ${-13 * k} -22`, 'none', 10, hair))
      + path('M-8 16Q-14 36 2 36Q14 36 10 22', '#e58a62', 7) + dot(-50, 34, 3.5, '#a85f38') + dot(-42, 42, 3.5, '#a85f38') + dot(50, 34, 3.5, '#a85f38') + dot(42, 43, 3.5, '#a85f38')
      + (mood === 'glad' ? path('M-30 48Q0 58 30 48Q24 76 0 76Q-24 76 -30 48Z', PAPER, 7) + path('M8 53L18 51V62L9 63Z', GOLD, 4) : mood === 'cross' ? path('M-20 64Q0 50 20 64', 'none', 8) : path('M-22 56Q2 68 24 52', 'none', 8))
      + path('M-60 -42Q-62 -112 0 -112Q62 -112 60 -42Z', own) + path('M0 -110V-58M-34 -100Q-30 -78 -32 -56M34 -100Q30 -78 32 -56', 'none', 5) + path('M-106 -18Q-86 -58 0 -60Q86 -58 106 -18Q60 -38 0 -38Q-60 -38 -106 -18Z', own);
  } },
  // A letter box: straight up and down with a round top, half-moon glasses, and a mouth that is a slot. When pleased there is something in it.
  post: { near: [-104, -114, 208], draw(own, mood) {
    const skin = '#8d5b3c', hair = '#d9d5cb', brow = { calm: 0, glad: -5, cross: 5 }[mood], lens = x => path(`M${x - 19} 2H${x + 19}Q${x + 19} 24 ${x} 24Q${x - 19} 24 ${x - 19} 2Z`, PAPER, 6);
    return path('M-100 134V122Q-94 98 -48 94H48Q94 98 100 122V134Z', own) + path('M-18 94L0 114L18 94Z', PAPER, 7) + path('M-78 98L62 136', 'none', 15) + path('M-78 98L62 136', 'none', 5, GOLD)
      + path('M-52 -14H-60Q-70 -12 -69 2Q-68 16 -54 16M52 -14H60Q70 -12 69 2Q68 16 54 16', skin)
      + path('M-52 -64H52V68Q52 98 22 98H-22Q-52 98 -52 68Z', skin) + path('M-52 -46H-38V-18L-52 -8ZM52 -46H38V-18L52 -8Z', hair, 6)
      + lens(-23) + lens(23) + path('M-4 6Q0 2 4 6', 'none', 5) + dot(-23, mood === 'glad' ? 9 : 11, 5) + dot(23, mood === 'glad' ? 9 : 11, 5)
      + path(`M-40 ${-18 - brow}L-12 ${-18 + brow}M40 ${-18 - brow}L12 ${-18 + brow}`, 'none', 9, hair)
      + path('M-3 8L-9 44H7', 'none', 7)
      + (mood === 'glad' ? path('M-32 60H32V72H-32Z', INK, 7) + path('M-20 50H18V68H-20Z', PAPER, 5) + path('M-20 50L-1 60L18 50', 'none', 4) : mood === 'cross' ? path('M-26 64H26V70H-26Z', INK, 7) : path('M-30 62H30V72H-30Z', INK, 7))
      + path('M-58 -52V-82Q-58 -112 0 -112Q58 -112 58 -82V-52Z', own) + path('M-66 -52H66', 'none', 14) + path('M-17 -92H17V-68H-17Z', GOLD, 6) + path('M-17 -92L0 -79L17 -92', 'none', 5);
  } },
  // Tall: a tower of hair with a crown on top, eyes that have seen better, and only one earring. The brooch is a little crate.
  duchess: { near: [-96, -112, 192], draw(own, mood) {
    const skin = '#f7dccb', hair = '#cfc9dc', shade = '#a49cb8', lid = { calm: 3, glad: 7, cross: 0 }[mood];
    const eye = x => path(`M${x - 16} ${-6 + lid}H${x + 16}A16 ${15 - lid} 0 0 1 ${x - 16} ${-6 + lid}Z`, PAPER, 7) + dot(x, 0 + lid * 0.6, 5.5) + path(`M${x + 16 * Math.sign(x)} ${-6 + lid}l${10 * Math.sign(x)} -7`, 'none', 6);
    return path('M-100 134Q-92 96 -40 88H40Q92 96 100 134Z', own) + path('M-22 56V94H22V56Z', skin)
      + path('M-52 86Q-30 100 0 100Q30 100 52 86L62 112Q30 128 0 128Q-30 128 -62 112Z', PAPER)
      + path('M-60 10Q-88 -4 -80 -34Q-92 -64 -66 -82Q-66 -122 -30 -122Q0 -142 30 -122Q66 -122 66 -82Q92 -64 80 -34Q88 -4 60 10Z', hair)
      + dot(56, 40, 10, GOLD, 7)
      + path('M-54 -34Q-56 34 -30 60Q0 84 30 60Q56 34 54 -34Q30 -58 0 -40Q-30 -58 -54 -34Z', skin)
      + path('M-44 -72Q-22 -98 0 -74Q22 -98 44 -72M-66 -40Q-72 -58 -56 -66M66 -40Q72 -58 56 -66', 'none', 6, shade)
      + eye(-26) + eye(26) + (mood === 'cross' ? path('M-44 -26L-16 -16M44 -26L16 -16', 'none', 7) : path('M-44 -20Q-28 -36 -14 -24M44 -20Q28 -36 14 -24', 'none', 6))
      + path('M-2 6Q-10 24 4 26', 'none', 6) + dot(26, 38, 4)
      + (mood === 'glad' ? path('M-18 42Q0 50 18 42Q12 60 0 60Q-12 60 -18 42Z', '#c23b52', 6) : mood === 'cross' ? path('M-13 52Q0 42 13 52', 'none', 8, '#c23b52') : path('M-14 44Q2 54 16 42', 'none', 8, '#c23b52'))
      + path('M-30 -112L-36 -146L-15 -130L0 -150L15 -130L36 -146L30 -112Z', GOLD, 7)
      + path('M-13 98H13V122H-13Z', GOLD, 6) + path('M-13 98L13 122M13 98L-13 122', 'none', 4);
  } },
};
const cache = {};
function svg(id, own = '#888888', mood = 'calm', near = false) { // near: cropped square, for small sizes
  const H = HEADS[id], [x, y, w] = H.near;
  return cache[id + own + mood + near] ||= `<svg viewBox="${near ? [x, y, w, w].join(' ') : '-112 -150 224 280'}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${H.draw(own, mood)}</svg>`;
}
const Faces = { svg, has: id => id in HEADS };
if (typeof module !== 'undefined') module.exports = Faces; else root.Faces = Faces;
})(typeof self !== 'undefined' ? self : globalThis);
