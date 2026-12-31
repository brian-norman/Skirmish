// What the menu offers and leads with, by what the player has left behind.
import { describe, expect, test } from 'vitest';
import { build, MISSIONS } from '../../../src/campaign.ts';
import { menuChoices, singleWarNote, warLength } from '../../../src/main/menu-choices.ts';
import type { Choice, ChoiceId, Progress } from '../../../src/main/menu-choices.ts';
import type {
  SavedLesson,
  SavedLodge,
  SavedMission,
  SavedTicket,
  SavedWar,
} from '../../../src/main/types.ts';
import * as Sim from '../../../src/sim.ts';

const warOnDay = (day: number): SavedWar => ({
  s: { ...Sim.create({ players: 2 }), day },
  level: 'normal',
});
const lesson: SavedLesson = { ...warOnDay(0), step: 'wood' };
const mission: SavedMission = { s: build('posts'), level: 'normal' };
// Only the code of a room is looked at here.
const lodge = { code: 'HOST' } as SavedLodge;
const ticket = { code: 'WXYZ' } as SavedTicket;
const allWon = Object.fromEntries(MISSIONS.map(({ id }) => [id, { day: 1 }]));

/** Somebody who opens the game for the first time, but for these changes. */
const progress = (changes: Partial<Progress> = {}): Progress => ({
  lodge: null,
  ticket: null,
  singleWar: null,
  firstWar: null,
  lesson: null,
  mission: null,
  won: {},
  learnt: 0,
  wars: 0,
  ...changes,
});
const EVERYTHING = {
  ticket,
  singleWar: warOnDay(4),
  firstWar: warOnDay(1),
  lesson,
  mission,
  won: { crates: { day: 3 } },
};
const at = (place: Choice['place'], choices: Choice[]) =>
  choices.filter((choice) => choice.place === place).map(({ id }) => id);
const choiceOf = (id: ChoiceId, changes: Partial<Progress>) =>
  menuChoices(progress(changes)).find((choice) => choice.id === id)!; // every id is in every menu

describe('the menu leads with', () => {
  test.each<{ name: string; changes: Partial<Progress>; lead: ChoiceId }>([
    { name: 'the first war, for somebody new', changes: {}, lead: 'firstBtn' },
    { name: 'the campaign once the basics are learnt', changes: { learnt: 1 }, lead: 'campaignBtn' },
    { name: 'the first war after three wars without it', changes: { wars: 3 }, lead: 'firstBtn' },
    { name: 'the campaign after four', changes: { wars: 4 }, lead: 'campaignBtn' },
    {
      name: 'the campaign once it is begun',
      changes: { won: { crates: { day: 2 } } },
      lead: 'campaignBtn',
    },
    { name: 'a single war once the story is over', changes: { won: allWon }, lead: 'soloBtn' },
    {
      name: 'a mission that was left, even when the story is over',
      changes: { won: allWon, mission },
      lead: 'campaignBtn',
    },
    { name: 'a mission before the first war', changes: { mission }, lead: 'campaignBtn' },
    { name: 'a lesson before a mission', changes: { mission, lesson, learnt: 1 }, lead: 'learn' },
    {
      name: 'a first war before a lesson',
      changes: { ...EVERYTHING, ticket: null, singleWar: null },
      lead: 'firstBtn',
    },
    { name: 'a single war before a first one', changes: { ...EVERYTHING, ticket: null }, lead: 'resume' },
    { name: 'an online war before all of these', changes: EVERYTHING, lead: 'rejoin' },
    { name: 'the room where others wait', changes: { lodge }, lead: 'rejoin' },
  ])('$name', ({ changes, lead }) => {
    expect(at('lead', menuChoices(progress(changes)))).toEqual([lead]);
  });
});

describe('the rest', () => {
  test('is little for somebody new', () => {
    const choices = menuChoices(progress());

    expect(at('choice', choices)).toEqual(['campaignBtn', 'soloBtn', 'friendsBtn']);
    expect(at('link', choices)).toEqual([]);
    expect(at('absent', choices)).toEqual(['rejoin', 'resume', 'learn']);
  });

  test('has what was left behind as well', () => {
    const choices = menuChoices(progress(EVERYTHING));

    expect(at('choice', choices)).toEqual([
      'resume',
      'firstBtn',
      'learn',
      'campaignBtn',
      'soloBtn',
      'friendsBtn',
    ]);
  });

  test('has the first war and the practice map at the foot for whoever knows how to play', () => {
    expect(at('link', menuChoices(progress({ learnt: 2, wars: 9 })))).toEqual(['firstBtn', 'learn']);
  });

  test('offers the practice map after the basics', () => {
    expect(at('choice', menuChoices(progress({ learnt: 1 })))).toContain('learn');
  });
});

describe('it says', () => {
  test.each<{ name: string; id: ChoiceId; changes: Partial<Progress>; title: string; more: string }>([
    {
      name: 'our own room',
      id: 'rejoin',
      changes: { lodge },
      title: 'Back to room HOST',
      more: 'You are the host',
    },
    {
      name: 'a war with others',
      id: 'rejoin',
      changes: { ticket },
      title: 'Rejoin room WXYZ',
      more: 'Take your colour back',
    },
    {
      name: 'a single war',
      id: 'resume',
      changes: { singleWar: warOnDay(4) },
      title: 'Resume war',
      more: 'You left on day 5',
    },
    {
      name: 'a first war that was left',
      id: 'firstBtn',
      changes: { firstWar: warOnDay(0) },
      title: 'Resume first war',
      more: 'You left on day 1',
    },
    {
      name: 'a first war',
      id: 'firstBtn',
      changes: {},
      title: 'Learn to play',
      more: 'A real war, with a little help',
    },
    {
      name: 'a lesson that was left',
      id: 'learn',
      changes: { lesson },
      title: 'Resume practice',
      more: 'Pick up where you left off',
    },
    {
      name: 'a campaign to begin',
      id: 'campaignBtn',
      changes: {},
      title: 'Campaign',
      more: `A story in ${MISSIONS.length} missions`,
    },
    {
      name: 'a campaign to go on with',
      id: 'campaignBtn',
      changes: { won: { crates: { day: 1 } } },
      title: 'Campaign',
      more: `Next: “${MISSIONS[1].name}”`,
    },
    {
      name: 'a mission that was left',
      id: 'campaignBtn',
      changes: { mission },
      title: 'Campaign',
      more: `Continue “${MISSIONS[1].name}”`,
    },
    {
      name: 'a campaign that is over',
      id: 'campaignBtn',
      changes: { won: allWon },
      title: 'Campaign',
      more: `A story in ${MISSIONS.length} missions`,
    },
  ])('$name: $title', ({ id, changes, title, more }) => {
    expect(choiceOf(id, changes)).toMatchObject({ name: title, more });
  });
});

// A save that was cut short or changed by hand. The menu is the first thing the page shows, so then it shows nothing, every time it is opened.
test.fails('a save without a war in it does not keep the menu from opening', () => {
  const broken = JSON.parse('{"level":"normal"}');

  expect(() => menuChoices(progress({ singleWar: broken }))).not.toThrow();
});

test('a new single war warns that it replaces the last', () => {
  expect(singleWarNote(warOnDay(4))).toBe('This replaces the war you left on day 5.');
  expect(singleWarNote(null)).toBe('Every rival is out for themselves.');
});

test.each([
  [1, /^Small/],
  [2, /^Small/],
  [3, /^Medium/],
  [5, /^Medium/],
  [6, /^Big/],
  [7, /^Big/],
])('with %i rivals: %s', (rivals, say) => {
  expect(warLength(rivals)).toMatch(say);
});
