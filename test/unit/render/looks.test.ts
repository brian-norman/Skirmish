// Colours and pictures (src/render/palette.ts, src/render/pieces/piece-looks.ts).
import { describe, expect, test } from 'vitest';
import { DARK_PALETTE, LIGHT_PALETTE, LINES, ownerColour } from '../../../src/render/palette.ts';
import { icon, PIECES, sizeOf } from '../../../src/render/pieces/piece-looks.ts';
import type { PieceName } from '../../../src/render/types.ts';
import { emptyWar } from '../sim/small-war.ts';

describe('colours', () => {
  test('each of the eight players has one of their own, with ink that reads on it', () => {
    expect(new Set(LINES.map((line) => line.c)).size).toBe(8);
    expect(new Set(LINES.map((line) => line.name)).size).toBe(8);
    for (const { name, c: colour, on } of LINES) {
      expect(colour, name).toMatch(/^#[0-9a-f]{6}$/);
      expect(['#fff', '#1d1d1b'], name).toContain(on);
    }
  });

  test('both palettes have the same entries, and nothing is missing', () => {
    expect(Object.keys(DARK_PALETTE)).toEqual(Object.keys(LIGHT_PALETTE));
    expect(Object.values({ ...LIGHT_PALETTE }).every(Boolean)).toBe(true);
    expect(Object.values({ ...DARK_PALETTE }).every(Boolean)).toBe(true);
  });

  test.each([
    { name: 'light', palette: LIGHT_PALETTE },
    { name: 'dark', palette: DARK_PALETTE },
  ])('a thing has the colour its owner chose, and grey when nobody owns it: $name', ({ palette }) => {
    const war = emptyWar(8);
    war.players.forEach((player, i) => (player.color = 7 - i));

    const colours = war.players.map((player) => ownerColour(war, player.id, palette));

    expect(colours).toEqual(LINES.map((line) => line.c).toReversed());
    expect(ownerColour(war, -1, palette)).toBe(palette.none);
  });
});

describe('icon', () => {
  test.each(Object.keys(PIECES) as PieceName[])('%s has a picture with every part of its look', (name) => {
    const picture = icon(name);

    expect(picture).toMatch(/^<svg class="piece( fine)?" .*<\/svg>$/);
    for (const part of ['body', 'gap', 'line', 'shine'] as const) {
      const path = PIECES[name][part];
      expect(picture.includes(`class="${part}"`), part).toBe(!!path);
      if (path) expect(picture).toContain(`d="${path}"`);
    }
  });

  test('only the bomb is turned', () => {
    expect(icon('strike')).toContain('rotate(35)');
    expect(icon('castle')).toContain('rotate(0)');
  });

  test('those with a size of their own have finer lines', () => {
    expect([sizeOf('castle'), sizeOf('palace')]).toEqual([1, 1.9]);
    expect(icon('castle')).not.toContain('fine');
    expect(icon('palace')).toContain('class="piece fine"');
  });
});
