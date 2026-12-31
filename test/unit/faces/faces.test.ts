// The portraits of the campaign's characters (src/faces.ts), as text. How they look is for people to judge.
import { describe, expect, test } from 'vitest';
import * as Campaign from '../../../src/campaign.ts';
import type { CharacterId, Mood } from '../../../src/campaign.ts';
import * as Faces from '../../../src/faces.ts';

const OWN = '#123456';
const MOODS: Mood[] = ['calm', 'glad', 'cross'];
const cast = Object.keys(Campaign.CAST) as CharacterId[];

/** The tags that are open at the end of a piece of SVG, or closed out of order. */
function unclosedTags(svg: string): string[] {
  const open: string[] = [];
  for (const [, closing, name, single] of svg.matchAll(/<(\/?)(\w+)[^>]*?(\/?)>/g)) {
    if (single) continue;
    if (closing && open.at(-1) === name) open.pop();
    else open.push(closing + name);
  }
  return open;
}

describe.each(cast)('%s', (id) => {
  test.each(MOODS)('%s is a whole picture', (mood) => {
    const svg = Faces.svg(id, OWN, mood);

    expect(svg).toMatch(/^<svg viewBox="-112 -150 224 280"/);
    expect(svg).not.toMatch(/NaN|undefined|null/);
    expect(unclosedTags(svg)).toEqual([]);
  });

  test('looks different in every mood', () => {
    expect(new Set(MOODS.map((mood) => Faces.svg(id, OWN, mood))).size).toBe(MOODS.length);
  });

  test('is calm unless told', () => {
    expect(Faces.svg(id, OWN)).toBe(Faces.svg(id, OWN, 'calm'));
  });

  test('wears the colour asked for', () => {
    const blue = Faces.svg(id, '#0000ff');

    expect(blue).toContain('#0000ff');
    expect(Faces.svg(id, OWN)).toBe(blue.replaceAll('#0000ff', OWN));
  });

  test('is the same picture up close, cropped to a square', () => {
    const inside = (svg: string) => svg.slice(svg.indexOf('>'));
    const near = Faces.svg(id, OWN, 'glad', true);
    const [, , width, height] = /viewBox="([^"]+)"/.exec(near)![1].split(' ').map(Number);

    expect(width).toBe(height);
    expect(inside(near)).toBe(inside(Faces.svg(id, OWN, 'glad')));
  });
});
