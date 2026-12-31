// The pieces of music (src/songs.ts): what music.ts counts on when it plays them.
import { describe, expect, test } from 'vitest';
import * as Campaign from '../../../src/campaign.ts';
import { SETS, SONGS } from '../../../src/songs.ts';

/** The tune is this many bars, and so is a round of the chords, or a part of it. */
const PHRASE = 8;
const NOTES_IN_CHORD = 5;

const songs = Object.values(SONGS);

describe.each(songs)('$name', (song) => {
  test('goes by its own name', () => {
    expect(SONGS[song.name as keyof typeof SONGS]).toBe(song);
  });

  test('has only numbers in its notes, in the range of the instruments', () => {
    const pitches = [...song.tune.map(([, pitch]) => pitch), ...song.chords.flat()];
    for (const pitch of pitches) {
      expect(pitch).toBeGreaterThanOrEqual(40);
      expect(pitch).toBeLessThanOrEqual(80);
    }
  });

  test('has a tune of eight bars, one note at a time', () => {
    expect(song.tune.size).toBe(PHRASE * song.len);
    let free = 0;
    for (const [at, , length] of song.tune) {
      expect(at).toBeGreaterThanOrEqual(free);
      free = at + length;
    }
    expect(free).toBeLessThanOrEqual(song.tune.size);
  });

  test('comes round to its first chord when the tune begins again', () => {
    expect(PHRASE % (song.chords.length * song.hold)).toBe(0);
  });

  test('has a sign for every sixteenth of a bar in each part', () => {
    const { snare, hats, anvil, toms, timp, bass, chug, len } = song;
    const written = [
      ...[snare, hats, anvil].map((part) => ({ part, signs: /^[1-9.]+$/ })),
      { part: toms, signs: /^[a-cA-C.]+$/ },
      ...[timp, bass, chug].map((part) => ({ part, signs: /^[rfoRFO.]+$/ })),
    ];
    for (const { part, signs } of written) {
      if (part === undefined) continue;
      expect(part).toHaveLength(len);
      expect(part).toMatch(signs);
    }
  });

  test('has a call that fits into two bars, on notes of the chord', () => {
    for (const [at, note, length] of song.call) {
      expect(at + length).toBeLessThanOrEqual(2 * song.len);
      expect(note).toBeLessThan(NOTES_IN_CHORD);
    }
  });
});

describe('the sets', () => {
  test('have one for each character of the campaign, besides the three of any war', () => {
    expect(Object.keys(SETS).sort()).toEqual(['war', 'last', 'stand', ...Object.keys(Campaign.CAST)].sort());
  });

  test('name pieces that there are, none twice in a set', () => {
    for (const names of Object.values(SETS)) {
      expect(new Set(names).size).toBe(names.length);
      for (const name of names) expect(SONGS).toHaveProperty(name);
    }
  });

  test('leave no piece unheard', () => {
    expect(new Set(Object.values(SETS).flat())).toEqual(new Set(Object.keys(SONGS)));
  });
});
