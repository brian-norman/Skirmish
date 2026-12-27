'use strict';
// Portraits of the campaign's rivals, in the style of the map: flat colours, one thick ink line, and a simple shape each
// (the Magpie is a triangle, the Mason a square). Middle of the face is 0, 0. Faces.svg(id, colour, mood).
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
};
const cache = {};
function svg(id, own = '#888888', mood = 'calm', near = false) { // near: cropped square, for small sizes
  const H = HEADS[id], [x, y, w] = H.near;
  return cache[id + own + mood + near] ||= `<svg viewBox="${near ? [x, y, w, w].join(' ') : '-112 -150 224 280'}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${H.draw(own, mood)}</svg>`;
}
const Faces = { svg, has: id => id in HEADS };
if (typeof module !== 'undefined') module.exports = Faces; else root.Faces = Faces;
})(typeof self !== 'undefined' ? self : globalThis);
globalThis.build?.('ff567028'); // written by test/stamp.js
