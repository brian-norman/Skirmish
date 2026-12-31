// Portraits of the campaign's characters, in the style of the map: flat colours, one thick ink line, and a simple shape each
// (the Magpie is a triangle, the Mason a square, the Beekeeper a dome, the Major a wide hat over a moustache, the Duchess an oval in long waves under a tiara, the Postmaster a letter box).
// They know each other, and it shows: the twins share a nose, and the Magpie and the Duchess a pair of earrings.
// Each has a file in faces/, with their picture as pieces of SVG. drawing.ts explains how to read those, and features.ts has what several of them share.
import type { CharacterId, Mood } from './campaign/state.ts';
import { bees } from './faces/bees.ts';
import type { Head } from './faces/drawing.ts';
import { duchess } from './faces/duchess.ts';
import { magpie } from './faces/magpie.ts';
import { major } from './faces/major.ts';
import { mason } from './faces/mason.ts';
import { post } from './faces/post.ts';

const HEADS: Record<CharacterId, Head> = { magpie, mason, bees, major, post, duchess };
/** What is seen of a portrait at full size, as an SVG viewBox. */
const WHOLE = '-112 -150 224 280';

/** Portraits that have been drawn, by all that `svg` was told. */
const drawn: Record<string, string> = {};

function portrait(id: CharacterId, own: string, mood: Mood, near: boolean): string {
  const head = HEADS[id];
  const [left, top, width] = head.near;
  const seen = near ? [left, top, width, width].join(' ') : WHOLE;
  const picture = head.draw(own, mood).join('');
  return `<svg viewBox="${seen}" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true" focusable="false">${picture}</svg>`;
}

/** The portrait of a character as an SVG element, wearing the colour `own`. `near`: cropped square, for small sizes. */
export function svg(id: CharacterId, own = '#888888', mood: Mood = 'calm', near = false): string {
  return (drawn[id + own + mood + near] ||= portrait(id, own, mood, near));
}
