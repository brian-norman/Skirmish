// What the end screen says, for every way a war can end.
import { describe, expect, test } from 'vitest';
import * as Campaign from '../../../src/campaign.ts';
import {
  endWords,
  isPlaceWorthTelling,
  ordinal,
  placeOf,
  takerInWords,
} from '../../../src/main/end-words.ts';
import type { EndedWar } from '../../../src/main/end-words.ts';
import type { Viewer } from '../../../src/main/player-names.ts';
import { alone, firstWar, inTeams, online, onlineInTeams, onMission } from './small-table.ts';

const [ME, RED, YELLOW, GREEN] = [0, 1, 2, 3];

interface Ending {
  /** Who won. Null while others fight on. */
  over: number | null;
  /** Who is out, */
  out?: number[];
  /** and who gave up. */
  gave?: number[];
  /** Who took our last base. */
  by?: number;
  isLesson?: boolean;
  warsBefore?: number;
}
/** A war that ended like this. */
function ended(viewer: Viewer, { over, out = [], gave = [], by = -1, ...more }: Ending): EndedWar {
  const { s, seat } = viewer;
  s.over = over;
  for (const player of [...out, ...gave]) s.players[player].alive = false;
  for (const player of gave) s.players[player].gave = true;
  s.players[seat].by = by;
  const victory = over !== null && s.players[over].team === s.players[seat].team;
  return { ...viewer, victory, isLesson: false, warsBefore: 5, ...more };
}

type Row = [ending: string, war: EndedWar, title: string, text: string, again: string];

const ROWS: Row[] = [
  // against the computer
  [
    'won',
    ended(alone(), { over: ME, out: [RED, YELLOW, GREEN] }),
    'Last colour standing',
    'Every base on the map is yours.',
    'Play again',
  ],
  [
    'won, as the last rival gave up',
    ended(alone(), { over: ME, out: [RED, YELLOW], gave: [GREEN] }),
    'Last colour standing',
    'Green conceded. The map is yours.',
    'Play again',
  ],
  [
    'lost, while the others fight on',
    ended(alone(), { over: null, out: [ME] }),
    'End of the line',
    'Your last base has been taken.',
    'Play again',
  ],
  [
    'given up, while the others fight on',
    ended(alone(), { over: null, gave: [ME] }),
    'You conceded',
    'The others fight on.',
    'Play again',
  ],
  [
    'given up, against one',
    ended(alone(), { over: RED, gave: [ME] }),
    'You conceded',
    'The map goes to Red.',
    'Play again',
  ],
  // in teams
  [
    'won by the team',
    ended(inTeams(), { over: RED, out: [YELLOW, GREEN] }),
    'Your team wins',
    'Every base on the map is in your hands.',
    'Play again',
  ],
  [
    'won by the team without us',
    ended(inTeams(), { over: RED, out: [ME, YELLOW, GREEN] }),
    'Your team wins',
    'You fell, but your team took every base on the map.',
    'Play again',
  ],
  [
    'lost by the team',
    ended(inTeams(), { over: YELLOW, out: [ME, RED] }),
    'Your team is beaten',
    'Yellow and Green took the whole map.',
    'Play again',
  ],
  [
    'out, while the team fights on',
    ended(inTeams(), { over: null, out: [ME] }),
    'You are out',
    'Your last base has been taken.',
    'Play again',
  ],
  [
    'given up, while the team fights on',
    ended(inTeams(), { over: null, gave: [ME] }),
    'You conceded',
    'Your team fights on, and can still win it for you.',
    'Play again',
  ],
  [
    'given up, and lost by the team',
    ended(inTeams(), { over: YELLOW, gave: [ME], out: [RED] }),
    'You conceded',
    'Yellow and Green took the whole map.',
    'Play again',
  ],
  // online
  [
    'online, won',
    ended(online(), { over: ME, out: [RED, YELLOW, GREEN] }),
    'Last colour standing',
    'Every base on the map is yours.',
    'Rematch',
  ],
  [
    'online, lost to a person',
    ended(online(), { over: RED, out: [ME, YELLOW, GREEN] }),
    'End of the line',
    'Bob took the whole map.',
    'Rematch',
  ],
  [
    'online, lost to a computer',
    ended(online(), { over: YELLOW, out: [ME, RED, GREEN] }),
    'End of the line',
    'Yellow took the whole map.',
    'Rematch',
  ],
  [
    'online, out while the others fight on',
    ended(online(), { over: null, out: [ME] }),
    'End of the line',
    'Your last base has been taken. The others fight on.',
    'New room',
  ],
  [
    'online, out while the team fights on',
    ended(onlineInTeams(), { over: null, out: [ME] }),
    'You are out',
    'Your last base has been taken. Your team fights on, and can still win it for you.',
    'New room',
  ],
  // learning
  [
    'the practice map',
    ended(alone(), { over: ME, isLesson: true }),
    'You are ready',
    'You have used every trick in the game. Now try them on somebody who fights back.',
    'Play for real',
  ],
  [
    'the practice map, by somebody who never played a war',
    ended(alone(), { over: ME, isLesson: true, warsBefore: 0 }),
    'You are ready',
    'You have used every trick in the game. Now try them on somebody who fights back.',
    'Play an easy war',
  ],
  [
    'the first war, won',
    ended(firstWar(), { over: ME, out: [RED], warsBefore: 0 }),
    'You won your first war',
    'Every base on the map is yours.',
    'Play two easy rivals',
  ],
  [
    'the first war, won by somebody who has played others',
    ended(firstWar(), { over: ME, out: [RED] }),
    'You won your first war',
    'Every base on the map is yours.',
    'Play a single war',
  ],
  [
    'the first war, lost',
    ended(firstWar(), { over: RED, out: [ME] }),
    'End of the line',
    'Your last base has been taken.',
    'Try again',
  ],
];

test.each(ROWS)('%s', (_, war, title, text, again) => {
  expect(endWords(war)).toMatchObject({ title, text, again });
});

test('only somebody who lost their first war gets advice', () => {
  expect(endWords(ended(firstWar(), { over: RED })).prize).toMatch(/^More buildings train more troops/);
  expect(endWords(ended(firstWar(), { over: ME })).prize).toBe('');
  expect(endWords(ended(alone(), { over: RED })).prize).toBe('');
});

describe('a mission', () => {
  const { name, tip, prize = '', won } = Campaign.MISSIONS[0];

  test('won: its name, the last word, and what comes next', () => {
    const [who, line] = won;

    expect(endWords(ended(onMission(), { over: ME }))).toEqual({
      title: name,
      text: Campaign.quote(who, line),
      prize,
      again: 'Next mission',
    });
  });

  test('the last one leads back to the campaign', () => {
    const war = ended({ s: Campaign.build(Campaign.MISSIONS.at(-1)!.id), seat: ME }, { over: ME });

    expect(endWords(war).again).toBe('Campaign');
  });

  test('lost: how to do better', () => {
    expect(endWords(ended(onMission(), { over: RED }))).toEqual({
      title: 'Not this time',
      text: 'Your last base has been taken.',
      prize: tip,
      again: 'Try again',
    });
  });

  test('lost for a reason of its own', () => {
    const viewer = onMission();
    viewer.s.mission!.why = 'The hive is empty.';

    expect(endWords(ended(viewer, { over: RED })).text).toBe('The hive is empty.');
  });
});

describe('who took our last base', () => {
  const rest = (war: EndedWar) => takerInWords(war, endWords(war).text)?.rest;

  test('is said before what became of the others', () => {
    const war = ended(online(), { over: null, out: [ME], by: YELLOW });

    expect(takerInWords(war, endWords(war).text)).toEqual({
      taker: YELLOW,
      rest: ' took your last base. The others fight on.',
    });
  });

  test('ends there when there is no more to say', () => {
    expect(rest(ended(alone(), { over: null, out: [ME], by: RED }))).toBe(' took your last base.');
  });

  test('when that won them the whole map', () => {
    expect(rest(ended(alone(), { over: RED, out: [ME], by: RED }))).toBe(
      ' took your last base, and with it the whole map.',
    );
  });

  test('when another won the map since', () => {
    expect(rest(ended(online(), { over: RED, out: [ME], by: YELLOW }))).toBe(
      ' took your last base. Bob took the whole map.',
    );
  });

  test.each([
    ['we won', ended(inTeams(), { over: RED, out: [ME], by: YELLOW })],
    ['we gave up', ended(alone(), { over: null, gave: [ME] })],
    ['we are still in the war', ended(alone(), { over: null, by: RED })],
  ])('is not said when %s', (_, war) => {
    expect(takerInWords(war, endWords(war).text)).toBeNull();
  });

  test('is not said when the mission has a reason of its own', () => {
    const war = ended(onMission(), { over: RED, out: [ME], by: RED });
    war.s.mission!.why = 'The hive is empty.';

    expect(takerInWords(war, endWords(war).text)).toBeNull();
  });
});

describe('the place we finished in', () => {
  test('is first for the winner, and otherwise where the war put us', () => {
    const lost = ended(alone(), { over: RED });
    lost.s.players[ME].place = 3;

    expect(placeOf(ended(alone(), { over: ME }))).toBe(1);
    expect(placeOf(lost)).toBe(3);
  });

  test.each([
    ['in a war of four', ended(alone(), { over: ME }), true],
    ['in teams', ended(inTeams(), { over: ME }), false],
    ['in a mission', ended(onMission(), { over: ME }), false],
    ['in a war of two', ended(firstWar(), { over: ME }), false],
    ['on the practice map', ended(alone(), { over: ME, isLesson: true }), false],
    ['without a place', ended(alone(), { over: null }), false],
  ])('is told %s: %#', (_, war, isTold) => {
    expect(isPlaceWorthTelling(war)).toBe(isTold);
  });

  test.each([
    [1, '1st'],
    [2, '2nd'],
    [3, '3rd'],
    [4, '4th'],
    [8, '8th'],
  ])('%d is %s', (place, words) => {
    expect(ordinal(place)).toBe(words);
  });
});
