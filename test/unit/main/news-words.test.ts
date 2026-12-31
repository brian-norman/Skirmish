// What the news says about every kind of event, for whoever looks on.
import { describe, expect, test } from 'vitest';
import { tellingsOf } from '../../../src/main/news-words.ts';
import type { Telling } from '../../../src/main/news-words.ts';
import type { Viewer } from '../../../src/main/player-names.ts';
import * as Sim from '../../../src/sim.ts';
import type { DuelSide, EventKind, EventMap, GameEvent } from '../../../src/sim.ts';
import { alone, firstWar, inTeams, online, onMission } from './small-table.ts';

const [ME, RED, YELLOW, GREEN] = [0, 1, 2, 3];
const { NOBODY } = Sim;
const AT = { x: 100, y: 100 };

// What the tests here do not care about
const drop = (kind: EventMap['drop']['kind']): GameEvent => ({ k: 'drop', ...AT, kind });
const open = (kind: EventMap['open']['kind'], owner: number, n = 4, from = NOBODY): GameEvent => ({
  k: 'open',
  ...AT,
  kind,
  o: owner,
  n,
  from,
});
const haul = (owner: number, was = NOBODY): GameEvent => ({ k: 'haul', ...AT, id: 1, o: owner, was });
const stand = (owner: number, on = true): GameEvent => ({ k: 'stand', ...AT, o: owner, on });
const out = (who: number, gave = false): GameEvent => ({ k: 'out', ...AT, who, by: RED, gave });
const crown = (owner: number): GameEvent => ({ k: 'crown', o: owner, was: NOBODY });
const take = (owner: number, was: number, more: Partial<EventMap['take']> = {}): GameEvent => ({
  k: 'take',
  ...AT,
  id: 1,
  o: owner,
  was,
  b: 'base',
  prize: 0,
  ...more,
});
const duel = (a: number, b: number, winner: -1 | 0 | 1 = 0, trump = false): GameEvent => {
  const side = (who: number, id: number): DuelSide => [who, 6, 0, id];
  return { k: 'duel', ...AT, a: side(a, 1), b: side(b, 2), ux: 1, uy: 0, w: winner, trump };
};

/** A line as a test writes it down: BIG for large letters, the colour it has, and its words. A note stands in brackets. */
const written = (telling: Telling) => {
  if (typeof telling === 'string') return `[${telling}]`;
  const { text, owner, big } = telling;
  const colour = ['blue', 'red', 'yellow', 'green'][owner] ?? 'plain';
  return `${big ? 'BIG ' : ''}${colour}: ${text}`;
};
const newsOf = (event: GameEvent, viewer: Viewer) => tellingsOf(event, viewer).map(written);

type Row = [who: string, event: GameEvent, news: string[]];

const ALONE: Row[] = [
  ['our walls are mended', { k: 'mend', o: ME, n: 3 }, ['blue: Dawn. 3 of your walls stand again']],
  ['a wall of a rival is mended', { k: 'mend', o: RED, n: 1 }, ['red: Dawn. Red has rebuilt 1 wall']],
  ['walls of a rival are mended', { k: 'mend', o: RED, n: 2 }, ['red: Dawn. Red has rebuilt 2 walls']],
  [
    'the endgame begins',
    { k: 'final' },
    ['BIG plain: The endgame', 'plain: Faster takeovers, and no wall lasts', '[final]'],
  ],
  ['our siege power ends', { k: 'spent', o: ME }, ['blue: Your siege power is spent']],
  ["a rival's siege power ends", { k: 'spent', o: RED }, ["red: Red's siege power is spent"]],

  ['a siege crate falls', drop('siege'), ['BIG plain: Siege crate coming!', '[siege]']],
  ['a wagon falls', drop('wagon'), ['plain: A wagon is falling. Bring it home', '[wagon]']],
  ['reinforcements fall', drop('reinforce'), ['plain: Supply drop: reinforcements', '[crate]']],
  ['an airstrike falls', drop('strike'), ['plain: Supply drop: airstrike', '[crate]']],
  ['double time falls', drop('rush'), ['plain: Supply drop: double time', '[crate]']],
  ['turncoats fall', drop('turncoat'), ['plain: Supply drop: turncoats', '[crate]']],

  [
    'we open a siege crate',
    open('siege', ME),
    ['BIG blue: Siege power!', 'blue: Attack now! Walls fall fast for a day'],
  ],
  [
    'a rival opens a siege crate',
    open('siege', RED),
    ['BIG red: Red has siege power', 'red: Guard your bases for a day'],
  ],
  ['our wagon is home', open('wagon', ME, 9), ['blue: The wagon is home! 9 troops climb out']],
  ["a rival's wagon is home", open('wagon', RED, 9), ['red: Red got a wagon home']],
  ['we open reinforcements', open('reinforce', ME, 5), ['blue: 5 reinforcements join you']],
  ['we open an airstrike', open('strike', ME, 0), ['blue: Airstrike ready. Drag it from the tray']],
  [
    'we open double time',
    open('rush', ME, 0),
    ['blue: Double time! Your troops are faster and charge sooner'],
  ],
  ['we open turncoats', open('turncoat', ME, 4, RED), ["blue: 4 of Red's troops join you"]],
  ['a rival opens any other crate', open('reinforce', RED), []],
  ['a rival turns our troops', open('turncoat', RED, 4, ME), ['red: Red turned 4 of your troops']],
  ['a rival turns none of our troops', open('turncoat', RED, 0, ME), []],
  ['a rival turns troops of another', open('turncoat', RED, 4, GREEN), []],

  ['we take a wagon along', haul(ME), ['blue: Your troops are walking the wagon home']],
  ['we take a wagon from a rival', haul(ME, RED), ['blue: The wagon is yours now! It is going home']],
  ['a rival takes a wagon along', haul(RED), ['red: Red is walking a wagon home']],
  ['a rival takes our wagon', haul(RED, ME), ['BIG red: Red took the wagon off you!']],
  ['a rival takes the wagon of another', haul(RED, GREEN), ['red: Red is walking a wagon home']],

  ['we get the crown', crown(ME), ['[crown]', 'blue: You wear the crown. Watch your back']],
  ['a rival gets the crown', crown(RED), ['[crown]', 'red: Red wears the crown. Rob them for troops']],
  ['nobody has the crown any more', crown(NOBODY), []],

  ['we make a last stand', stand(ME), ['BIG blue: Last stand!', 'blue: Extra die for troops near your base']],
  ['our last stand is over', stand(ME, false), []],
  ['a rival makes a last stand', stand(RED), []],

  ['we take a base', take(ME, RED), ['blue: You took a base from Red']],
  ['a rival takes our base', take(RED, ME), ['red: Red took one of your bases']],
  ['a rival takes the base of another', take(RED, GREEN), []],
  ['we take a base of nobody', take(ME, NOBODY), []],
  ['we take a barracks', take(ME, RED, { b: 'barracks' }), []],
  [
    'we take a barracks from the crown',
    take(ME, RED, { b: 'barracks', prize: 5 }),
    ['blue: 5 troops join you for robbing the crown'],
  ],
  [
    'we take a base from the crown',
    take(ME, RED, { prize: 5 }),
    ['blue: 5 troops join you for robbing the crown', 'blue: You took a base from Red'],
  ],
  ['a rival robs the crown', take(RED, GREEN, { b: 'castle', prize: 5 }), []],

  ['a rival is beaten', out(RED), ['BIG red: Red is out']],
  ['a rival gives up', out(RED, true), ['BIG red: Red concedes']],
  ['we are out, which the end screen says', out(ME), []],

  ['a clash of ours', duel(ME, RED), ['[dice]']],
  ['a clash of ours, the other way round', duel(RED, ME), ['[dice]']],
  ['we win a tie for having more reasons', duel(ME, RED, 0, true), ['[dice]', '[twice]']],
  ['the same from the other side', duel(RED, ME, 1, true), ['[dice]', '[twice]']],
  ['a rival wins a tie against us', duel(ME, RED, 1, true), ['[dice]']],
  ['a clash of others', duel(RED, GREEN, 0, true), []],
];

const IN_TEAMS: Row[] = [
  [
    'our partner opens a siege crate',
    open('siege', RED),
    ['BIG red: Red has siege power', 'red: Attack together while it lasts'],
  ],
  ['our partner takes over our wagon', haul(RED, ME), ['red: Red is walking a wagon home']],
  ['we take over the wagon of our partner', haul(ME, RED), ['blue: Your troops are walking the wagon home']],
  ['our partner gets the crown', crown(RED), ['[crown]', 'red: Red wears the crown. Help guard it']],
  ['our partner makes a last stand', stand(RED), ['red: Red is making a last stand. Send help']],
  ['our partner takes a base', take(RED, YELLOW), ['red: Red took a base from Yellow']],
  ['our partner loses a base', take(YELLOW, RED), ['yellow: Yellow took a base from Red']],
  ['our partner is out', out(RED), ['BIG red: Red is out']],
];

test.each(ALONE)('everyone for themselves: %s', (_, event, news) => {
  expect(newsOf(event, alone())).toEqual(news);
});

test.each(IN_TEAMS)('in teams: %s', (_, event, news) => {
  expect(newsOf(event, inTeams())).toEqual(news);
});

test('it depends on the seat of whoever looks on', () => {
  expect(newsOf(take(RED, YELLOW), alone(YELLOW))).toEqual(['red: Red took one of your bases']);
});

test('online people go by their names', () => {
  expect(newsOf(crown(RED), online())).toContain('red: Bob wears the crown. Rob them for troops');
});

test('nobody hears of a base that was the last one: that they are out is told by itself', () => {
  const viewer = alone();
  viewer.s.players[RED].alive = false;

  expect(newsOf(take(ME, RED), viewer)).toEqual([]);
});

test('once the war is over nobody is out any more', () => {
  const viewer = alone();
  viewer.s.over = ME;

  expect(newsOf(out(RED), viewer)).toEqual([]);
});

describe('a hit on a wall', () => {
  const hitBy = (owner: number, wallOwner: number) => {
    const viewer = alone();
    const troop = Sim.addTroop(viewer.s, owner, 100, 100);
    return newsOf({ k: 'hit', ...AT, o: wallOwner, id: 1, by: troop.id }, viewer);
  };

  test.each([
    ['by one of ours on a rival', ME, RED, ['[walls]']],
    ['by a rival on us', RED, ME, []],
    ['by a rival on another', RED, GREEN, []],
  ])('%s', (_, owner, wallOwner, news) => {
    expect(hitBy(owner, wallOwner)).toEqual(news);
  });
});

describe('something is said', () => {
  test('a notice is a line that stays longer', () => {
    const [line] = tellingsOf({ k: 'say', text: 'Look out', o: RED }, onMission());

    expect(line).toMatchObject({ text: 'Look out', owner: RED, said: true });
  });

  test('a big one comes in large letters, and is not said by anybody', () => {
    const [line] = tellingsOf({ k: 'say', text: 'Victory', o: RED, big: true }, onMission());

    expect(line).toMatchObject({ big: true, said: false });
  });

  test('a character shows their face in a mission', () => {
    const [line] = tellingsOf({ k: 'say', text: 'Hello', o: RED, who: 'magpie', mood: 'glad' }, onMission());

    expect(line).toMatchObject({ who: 'magpie', mood: 'glad' });
  });

  test('and in no other war', () => {
    const [line] = tellingsOf({ k: 'say', text: 'Hello', o: RED, who: 'magpie' }, alone());

    expect(line).toMatchObject({ who: undefined });
  });
});

describe('in the first war', () => {
  test('the coach tells of the first crate', () => {
    expect(newsOf(drop('rush'), firstWar())).toEqual(['[crate]']);
  });

  test('and the news of those that follow', () => {
    const viewer = firstWar();
    viewer.s.coach.told.crate = 60;

    expect(newsOf(drop('rush'), viewer)).toEqual(['plain: Supply drop: double time', '[crate]']);
  });

  test('of the crown there is only the note', () => {
    expect(newsOf(crown(RED), firstWar())).toEqual(['[crown]']);
  });
});

test('somebody who joins brings up the note on teams', () => {
  expect(newsOf({ k: 'join', o: YELLOW }, onMission())).toEqual(['[team]']);
});

// What everybody sees or hears for themselves
const SILENT: { [Kind in EventKind]?: EventMap[Kind] } = {
  day: { day: 2 },
  spawn: { id: 1 },
  die: { ...AT, o: ME },
  break: { ...AT, o: ME },
  build: { ...AT, o: ME },
  over: { who: ME },
  turn: { ...AT, o: ME },
  aim: { ...AT, o: RED },
  boom: { ...AT, o: RED },
  betray: { ...AT, o: RED },
};
test.each(Object.entries(SILENT))('there is no news of %s', (k, details) => {
  expect(newsOf({ k, ...details } as GameEvent, inTeams())).toEqual([]);
});
