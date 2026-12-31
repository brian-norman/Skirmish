// The score on paper (src/music/band/): which piece plays, which chord and note belong to a step, and who plays the tune. Without any sound.
import { describe, expect, test } from 'vitest';
import {
  chordIn,
  isNewChord,
  notesOf,
  PHRASE_BARS,
  placeIn,
  tuneByStep,
} from '../../../src/music/band/bar-lines.ts';
import { writeMurmur } from '../../../src/music/band/murmur.ts';
import { emptyProgramme, nextPiece } from '../../../src/music/band/programme.ts';
import { hardnessOf, loudnessOfSign, pitchOfSign, tomOfSign } from '../../../src/music/band/signs.ts';
import { leadFor, strengthFor } from '../../../src/music/band/strength.ts';
import { seededRandom } from '../../../src/music/chance.ts';
import type { Mood } from '../../../src/music/types.ts';
import { SETS, SONGS } from '../../../src/songs.ts';

const DAYTIME: Mood = { size: 0.5, heat: 0, day: 0 };
const songs = Object.values(SONGS);

describe.each(songs)('the bars of $name', (song) => {
  const phrase = song.len * PHRASE_BARS;

  test('close where they began, after eight of them', () => {
    expect(placeIn(song, phrase)).toEqual({ bar: 8, inBar: 0, inTwoBars: 0, inPhrase: 0 });
    expect(placeIn(song, phrase - 1)).toMatchObject({ bar: 7, inBar: song.len - 1, inPhrase: phrase - 1 });
  });

  test('have every note of the tune, each at its step and over before the next', () => {
    const tune = tuneByStep(song);
    const starts = [...tune.keys()];

    expect(tune.size).toBe(song.tune.length);
    expect(Math.max(...starts)).toBeLessThan(phrase);
    starts.forEach((start, i) => {
      expect(start + tune.get(start)!.sixteenths).toBeLessThanOrEqual(starts[i + 1] ?? phrase);
    });
  });

  test('have a chord for each, which changes only where a new one begins', () => {
    for (let step = 1; step < phrase * 2; step++) {
      const place = placeIn(song, step);
      const isSame = chordIn(song, place.bar) === chordIn(song, placeIn(song, step - 1).bar);
      expect(isSame || isNewChord(song, place)).toBe(true);
    }
  });
});

test('the notes of a chord go on an octave higher from the sixth on, in the key of the day', () => {
  const note = notesOf([50, 57, 62, 65, 69], 3);

  expect([0, 4, 5, 9, 10].map(note)).toEqual([53, 72, 65, 84, 77]);
});

describe('the signs in a drum or a bass', () => {
  test.each([
    { sign: '9', hardness: 1 },
    { sign: '3', hardness: 1 / 3 },
    { sign: '0', hardness: 0 },
    { sign: '.', hardness: 0 },
  ])('"$sign" strikes with $hardness', ({ sign, hardness }) => {
    expect(hardnessOf(sign)).toBe(hardness);
  });

  test('are letters for the root, its fifth and its octave, and a capital is louder', () => {
    expect(['r', 'f', 'O'].map((sign) => pitchOfSign(sign, 50))).toEqual([50, 57, 62]);
    expect(loudnessOfSign('R')).toBeGreaterThan(loudnessOfSign('r'));
    expect(['a', 'B', 'c'].map(tomOfSign)).toEqual([0, 1, 2]);
  });
});

describe('the programme', () => {
  /** Every piece that is put on in so many steps, with the step. */
  function played(steps: number, moodAt: (step: number) => Mood) {
    const programme = emptyProgramme();
    const random = seededRandom(4);
    const pieces: { name: string; step: number }[] = [];
    for (let step = 0; step < steps; step++) {
      const piece = nextPiece(programme, random, step, moodAt(step));
      if (piece) pieces.push({ name: piece.name, step });
    }
    return pieces;
  }

  test('begins with the first piece of the set', () => {
    expect(played(1, () => DAYTIME)).toEqual([{ name: SETS.war[0], step: 0 }]);
    expect(played(1, () => ({ ...DAYTIME, set: 'duchess' }))).toEqual([{ name: SETS.duchess[0], step: 0 }]);
  });

  test('keeps a piece until a new day, and changes it at the end of two bars', () => {
    const { len } = SONGS[SETS.war[0]];
    const newDay = 10 * len + 5;

    const [, second] = played(12 * len + 1, (step) => ({ ...DAYTIME, day: step < newDay ? 0 : 1 }));

    expect(second.step).toBe(12 * len);
  });

  test('has another piece after forty bars of the same day', () => {
    const { len } = SONGS[SETS.war[0]];

    expect(played(40 * len + 1, () => DAYTIME).map(({ step }) => step)).toEqual([0, 40 * len]);
  });

  test('goes over to another set with the next bar, whatever the day', () => {
    const { len } = SONGS[SETS.war[0]];

    const pieces = played(len * 2, (step) => ({ ...DAYTIME, set: step < 3 ? 'war' : 'stand' }));

    expect(pieces).toEqual([
      { name: SETS.war[0], step: 0 },
      { name: SETS.stand[0], step: len },
    ]);
  });

  test('changes nothing while the game waits', () => {
    expect(played(2000, (step) => ({ ...DAYTIME, day: step, calm: step > 0 }))).toHaveLength(1);
  });

  test('has every piece of the set before one comes again, and never the same twice in a row', () => {
    const names = played(60000, (step) => ({ ...DAYTIME, day: step })).map(({ name }) => name);
    const once = SETS.war.length;

    expect(new Set(names.slice(0, once)).size).toBe(once);
    expect(names.length).toBeGreaterThan(20);
    expect(names.filter((name, i) => name === names[i - 1])).toEqual([]);
  });
});

describe('the murmur', () => {
  test('fits the bar, and has more notes in a bigger war', () => {
    const notesIn = (size: number) => {
      const { low, high } = writeMurmur(seededRandom(1), size, 16);
      expect([low.length, high.length]).toEqual([16, 12]);
      return [...low, ...high].filter((note) => note !== null).length;
    };

    expect(notesIn(1)).toBeGreaterThan(notesIn(0));
  });

  test.each(songs)('stays within the chord over $name', (song) => {
    const notes = Array.from({ length: 50 }, (_, seed) => writeMurmur(seededRandom(seed), 1, song.len));
    const all = notes.flatMap(({ low, high }) => [...low, ...high]).filter((note) => note !== null);

    expect(Math.min(...all)).toBeGreaterThanOrEqual(0);
    expect(Math.max(...all)).toBeLessThanOrEqual(7);
  });
});

describe('how much of the army plays', () => {
  test('grows with the war and the fighting, and is less by night', () => {
    const quiet = strengthFor({ size: 0, heat: 0, day: 0 }).force;

    expect(quiet).toBeGreaterThan(0);
    expect(strengthFor({ size: 1, heat: 0, day: 0 }).force).toBeGreaterThan(quiet);
    expect(strengthFor({ size: 0, heat: 0, day: 0, night: 1 }).force).toBeLessThan(quiet);
    expect(strengthFor({ size: 1, heat: 1, day: 0, night: 1 }).force).toBe(1);
  });

  test('is nothing while the game waits', () => {
    expect(strengthFor({ size: 1, heat: 1, day: 0, calm: true })).toEqual({ heat: 0, force: 0 });
  });
});

describe('who plays the tune of the march', () => {
  const [quiet, warm] = SONGS.march.lead;
  test.each([
    { what: 'the first time', round: 0, heat: 0, lead: quiet },
    { what: 'the second time, warmed up', round: 1, heat: 0.3, lead: warm },
    { what: 'the third time', round: 2, heat: 0, lead: null },
    { what: 'the third time in a battle', round: 2, heat: 0.9, lead: 'brass' },
    { what: 'in a battle', round: 0, heat: 0.9, lead: 'brass' },
    { what: 'the second time by night', round: 1, heat: 0.3, night: 1, lead: quiet },
    { what: 'while the game waits', round: 0, heat: 0.9, calm: true, lead: null },
  ])('$what: $lead', ({ round, heat, night, calm, lead }) => {
    const mood: Mood = { size: 0.8, heat, day: 0, night, calm };

    expect(leadFor(SONGS.march, round, strengthFor(mood), mood)).toBe(lead);
  });
});
