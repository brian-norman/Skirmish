// The numbers under the music: pitches, chance, noise and envelopes (pitch.ts, chance.ts, samples.ts and envelope.ts in src/music/).
import { describe, expect, test } from 'vitest';
import { evenHits, goesOn, pick, seededRandom, shuffle } from '../../../src/music/chance.ts';
import { riseAndFade, strikeAndFade } from '../../../src/music/envelope.ts';
import { frequencyOf, keyOf } from '../../../src/music/pitch.ts';
import {
  fillWithRoom,
  fillWithSoftNoise,
  fillWithWhiteNoise,
  peakCurve,
} from '../../../src/music/samples.ts';
import { SONGS } from '../../../src/songs.ts';
import { RecordedParam } from './recording-context.ts';
import type { Entry } from './recording-context.ts';

describe('a pitch', () => {
  test.each([
    { pitch: 69, frequency: 440, what: 'the note orchestras tune to' },
    { pitch: 57, frequency: 220, what: 'an octave below it' },
    { pitch: 81, frequency: 880, what: 'an octave above it' },
    { pitch: 60, frequency: 261.6256, what: 'the middle of a piano' },
    { pitch: 62, frequency: 293.6648, what: 'the D that everything is written on' },
  ])('$pitch swings $frequency times a second: $what', ({ pitch, frequency }) => {
    expect(frequencyOf(pitch)).toBeCloseTo(frequency, 4);
  });

  test('is one that people can hear, for every note of every piece in every key', () => {
    const written = Object.values(SONGS).flatMap(({ tune, chords }) => [
      ...tune.map(([, pitch]) => pitch),
      ...chords.flat(),
    ]);
    const played = written.flatMap((pitch) =>
      Array.from({ length: 7 }, (_, day) => frequencyOf(pitch + keyOf(day))),
    );

    expect(Math.min(...played)).toBeGreaterThan(50);
    expect(Math.max(...played)).toBeLessThan(2000);
  });
});

describe('the key', () => {
  test('is another every day of the week, and the same a week later', () => {
    const week = Array.from({ length: 7 }, (_, day) => keyOf(day));

    expect(new Set(week).size).toBe(7);
    expect(keyOf(0)).toBe(0);
    expect(keyOf(9)).toBe(keyOf(2));
  });
});

describe('chance', () => {
  const drawn = (seed: number) => Array.from({ length: 1000 }, seededRandom(seed));

  test('is the same for the same seed, and never leaves 0 to 1', () => {
    expect(drawn(3)).toEqual(drawn(3));
    expect(drawn(3)).not.toEqual(drawn(4));
    expect(Math.min(...drawn(3))).toBeGreaterThanOrEqual(0);
    expect(Math.max(...drawn(3))).toBeLessThan(1);
  });

  test('picks from the first to the last', () => {
    expect(pick(() => 0, ['a', 'b', 'c'])).toBe('a');
    expect(pick(() => 0.999, ['a', 'b', 'c'])).toBe('c');
  });

  test('shuffles only as many as it is told', () => {
    const list = [1, 2, 3, 4, 5, 6];

    shuffle(seededRandom(1), list, 5);

    expect(list.at(-1)).toBe(6);
    expect(list.toSorted()).toEqual([1, 2, 3, 4, 5, 6]);
    expect(list).not.toEqual([1, 2, 3, 4, 5, 6]);
  });

  test('lets something go on for at least, and at most, so many times', () => {
    expect([goesOn(() => 0, 3, 4, 3), goesOn(() => 0, 4, 4, 3)]).toEqual([true, false]);
    expect(goesOn(() => 0.999, 7, 4, 3)).toBe(false);
  });
});

test.each([
  { hits: 4, length: 16, bar: 'x...x...x...x...' },
  { hits: 3, length: 8, bar: 'x..x..x.' },
  { hits: 0, length: 4, bar: '....' },
])('$hits hits are spread evenly over $length steps', ({ hits, length, bar }) => {
  const spread = evenHits(hits, length);

  expect(spread.map((isHit) => (isHit ? 'x' : '.')).join('')).toBe(bar);
});

describe('noise', () => {
  const RATE = 8000;
  const loudest = (samples: Float32Array) => samples.reduce((most, one) => Math.max(most, Math.abs(one)), 0);

  test('stays within bounds', () => {
    const [white, soft, room] = Array.from({ length: 3 }, () => new Float32Array(RATE));

    fillWithWhiteNoise(white, seededRandom(1));
    fillWithSoftNoise(soft, seededRandom(1), RATE / 2);
    fillWithRoom(room, seededRandom(1));

    expect(loudest(white)).toBeGreaterThan(0.9);
    expect([white, soft, room].map(loudest).every((peak) => peak > 0 && peak <= 1.6)).toBe(true);
  });

  test('that is soft loops without a seam', () => {
    const samples = new Float32Array(RATE);

    fillWithSoftNoise(samples, seededRandom(2), RATE / 2);

    const steps = Array.from(samples.subarray(1), (sample, i) => Math.abs(sample - samples[i]));
    expect(Math.abs(samples[0] - samples[RATE - 1])).toBeLessThanOrEqual(Math.max(...steps));
  });

  test('of a room dies away', () => {
    const samples = new Float32Array(RATE);

    fillWithRoom(samples, seededRandom(1));

    const tenths = Array.from({ length: 10 }, (_, i) =>
      loudest(samples.subarray((i * RATE) / 10, ((i + 1) * RATE) / 10)),
    );
    expect(tenths[9]).toBeLessThan(tenths[0] / 50);
  });
});

describe('the curve that rounds off peaks', () => {
  const curve = peakCurve();
  const at = (level: number) => curve[(level / 2 + 1) * 512];

  test('leaves alone what is not loud', () => {
    for (const level of [-0.5, 0, 0.25, 0.5]) expect(at(level)).toBeCloseTo(level, 6);
  });

  test('never lets a peak through, nor turns louder into softer', () => {
    expect(at(2)).toBeLessThan(0.97);
    expect(at(-2)).toBeCloseTo(-at(2), 6);
    expect(curve.every((level, i) => i === 0 || level >= curve[i - 1])).toBe(true);
  });
});

describe('an envelope', () => {
  const recorded = (shape: (level: AudioParam) => void) => {
    const entries: Entry[] = [];
    shape(new RecordedParam(entries, 'level', 0) as unknown as AudioParam);
    return entries;
  };

  test('rises to its peak and fades', () => {
    expect(recorded((level) => riseAndFade(level, 10, 0.5, 0.8, 2))).toEqual([
      ['setValueAtTime', 'level', 0.0001, 10],
      ['linearRampToValueAtTime', 'level', 0.8, 10.5],
      ['exponentialRampToValueAtTime', 'level', 0.0001, 12.5],
    ]);
  });

  test('of something struck is at its peak at once', () => {
    expect(recorded((level) => strikeAndFade(level, 10, 0.8, 2))).toEqual([
      ['setValueAtTime', 'level', 0.8, 10],
      ['exponentialRampToValueAtTime', 'level', 0.0001, 12],
    ]);
  });
});
