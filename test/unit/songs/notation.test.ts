// How tunes and chords are read from text (src/songs/notation.ts).
import { describe, expect, test } from 'vitest';
import { readChords, readPitch, readTune } from '../../../src/songs/notation.ts';

describe('a note', () => {
  test.each([
    { name: 'C4', pitch: 60, what: 'the middle of a piano' },
    { name: 'B3', pitch: 59, what: 'the octave below, a semitone lower' },
    { name: 'A4', pitch: 69, what: 'the note orchestras tune to' },
    { name: 'C#4', pitch: 61, what: 'half a step up' },
    { name: 'Bb3', pitch: 58, what: 'half a step down' },
    { name: 'C0', pitch: 12, what: 'the lowest octave' },
  ])('$name is $pitch: $what', ({ name, pitch }) => {
    expect(readPitch(name)).toBe(pitch);
  });

  test.each(['H4', 'c4', 'C', 'C##4', 'C10', '', '-'])('"%s" is none', (name) => {
    expect(() => readPitch(name)).toThrow('No note');
  });
});

describe('a tune', () => {
  test('is notes one after the other', () => {
    expect([...readTune('D4 6 E4 2')]).toEqual([
      [0, 62, 6],
      [6, 64, 2],
    ]);
  });

  test('is as the example in notation.ts says', () => {
    const tune = readTune('D4 6 C#4 2 | - 8 A3 4');

    expect([...tune]).toEqual([
      [0, 62, 6],
      [6, 61, 2],
      [16, 57, 4],
    ]);
    expect(tune.size).toBe(20);
  });

  test('is as long with a rest at its end', () => {
    const tune = readTune('D4 4 - 12');

    expect(tune).toHaveLength(1);
    expect(tune.size).toBe(16);
  });

  test('sounds the same without its bar lines, and with more spaces', () => {
    expect(readTune(' D4 4 |  E4 4|F4 8 ')).toEqual(readTune('D4 4 E4 4 F4 8'));
  });

  test.each(['D4', 'D4 x', 'D4 0', 'D4 4 E4'])('"%s" lacks a length', (text) => {
    expect(() => readTune(text)).toThrow('is no length');
  });
});

describe('chords', () => {
  test('are five pitches each, by their names', () => {
    expect(readChords('Dm A')).toEqual([
      [50, 57, 62, 65, 69],
      [45, 52, 57, 61, 64],
    ]);
  });

  test.each(['Zz', 'dm', 'toString', ''])('"%s" is none', (name) => {
    expect(() => readChords(name)).toThrow('No chord');
  });
});
