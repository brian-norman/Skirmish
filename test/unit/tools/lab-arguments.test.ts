// What the command line of the lab means (tools/lab/lab/arguments.ts).
import { describe, expect, test } from 'vitest';
import { readArguments } from '../../../tools/lab/lab/arguments.ts';

const read = (line: string) => readArguments(line.split(' ').filter(Boolean));

describe('what is asked for', () => {
  test('is four ordinary players, without any arguments', () => {
    expect(read('')).toMatchObject({ players: [4], level: 'normal', withShapes: false });
    expect(read('')).not.toHaveProperty('wars');
  });

  test.each([
    { line: '2,3,6 --wars 60', players: [2, 3, 6], wars: 60 },
    { line: '--level hard --shapes', players: [4], level: 'hard', withShapes: true },
    { line: '--set crown.lead=1.1,supply.on=false', set: 'crown.lead=1.1,supply.on=false' },
    { line: '--mod idea.mjs --vs origin/main', mod: 'idea.mjs', vs: 'origin/main' },
    { line: '2 --suite strategies --only rusher,bomber', players: [2], only: ['rusher', 'bomber'] },
    { line: '3 --shape mere --real wars.json', players: [3], shape: 'mere', real: 'wars.json' },
  ])('$line', ({ line, ...request }) => {
    expect(read(line)).toMatchObject(request);
  });

  test('has a table of its own size in some suites', () => {
    expect.soft(read('2 --suite cards')).toMatchObject({ players: [4], suite: 'cards' });
    expect.soft(read('2 --suite skill')).toMatchObject({ players: [2], suite: 'skill' });
  });

  test('needs only two wars of each pair of strategies', () => {
    expect(read('2 --suite strategies --wars 2')).toMatchObject({ wars: 2 });
  });
});

describe('what makes no sense', () => {
  test.each([
    { line: 'foo', what: 'an unknown word' },
    { line: '9', what: 'too many players' },
    { line: '1', what: 'too few players' },
    { line: '--wars', what: 'an option without its value' },
  ])('$line: $what is named', ({ line }) => {
    expect(read(line)).toEqual({ complaint: expect.stringContaining(`what is ${line}?`) });
  });

  test.each([
    { line: '--wars 3', what: 'too few wars to say anything' },
    { line: '--suite strategies --wars 1', what: 'too few of a pair' },
    { line: '--level silly', what: 'no such level' },
    { line: '--suite nothing', what: 'no such suite' },
    { line: '--suite toString', what: 'a name that every object has' },
  ])('$line: $what', ({ line }) => {
    expect(read(line)).toEqual({ complaint: 'see the top of tools/lab/lab.ts' });
  });
});
