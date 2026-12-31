// Which note is due when, and what the line above the tray says.
import { describe, expect, test } from 'vitest';
import * as Coach from '../../../src/coach.ts';
import {
  hintFor,
  isLeftToCoach,
  NOTES,
  notesOnSurroundings,
  TIPS,
  withNote,
} from '../../../src/main/note-list.ts';
import * as Sim from '../../../src/sim.ts';
import type { State } from '../../../src/sim.ts';
import { emptyWar, withLake, withRiver } from '../sim/small-war.ts';
import { alone, firstWar } from './small-table.ts';

const [ME, RED] = [0, 1];

/** An empty map with room for troops, and one troop at the place where the lake and the river are. */
function troopAt(s: State, x: number, y: number, owner = ME) {
  addBase(s, ME);
  return Sim.addTroop(s, owner, x, y);
}
function addBase(s: State, owner: number) {
  s.structs.push({ id: s.next++, k: 'base', o: owner, x: 100, y: 700, spawn: 0, capBy: Sim.NOBODY, cap: 0 });
}
const due = (s: State, seat = ME) => [...notesOnSurroundings(s, seat)];

describe('what our troops stand on', () => {
  test('on open ground there is nothing to say', () => {
    const s = emptyWar();
    troopAt(s, 300, 100);

    expect(due(s)).toEqual([]);
  });

  test('a forest', () => {
    const s = emptyWar();
    troopAt(s, 300, 100).land = Sim.WOOD;

    expect(due(s)).toEqual(['wood']);
  });

  test('a hill', () => {
    const s = emptyWar();
    troopAt(s, 300, 100).high = 1;

    expect(due(s)).toEqual(['hill']);
  });

  test('a river', () => {
    const s = withRiver(emptyWar());
    troopAt(s, 500, 200);

    expect(due(s)).toEqual(['river']);
  });

  test('a bridge', () => {
    const s = withRiver(emptyWar(), [500, 400, 1, 0]);
    troopAt(s, 500, 400);

    expect(due(s)).toEqual(['river']);
  });

  test.each([
    ['near a shore', 380, ['lake']],
    ['well away from it', 350, []],
  ])('%s', (_, x, notes) => {
    const s = withLake(emptyWar());
    troopAt(s, x, 400);

    expect(due(s)).toEqual(notes);
  });

  test('is each told once, however many stand there', () => {
    const s = emptyWar();
    troopAt(s, 300, 100).land = Sim.WOOD;
    troopAt(s, 310, 100).land = Sim.WOOD;

    expect(due(s)).toEqual(['wood']);
  });

  test('what rivals stand on does not matter', () => {
    const s = emptyWar();
    troopAt(s, 300, 100, RED).land = Sim.WOOD;

    expect(due(s)).toEqual([]);
  });
});

describe('how the war stands for us', () => {
  test('no room for more troops', () => {
    const s = emptyWar();
    addBase(s, ME);
    for (let i = 0; i < Sim.housing(s, ME); i++) Sim.addTroop(s, ME, 300 + i, 100);

    expect(due(s)).toEqual(['full']);
  });

  test('far behind', () => {
    const s = emptyWar();
    addBase(s, ME);
    s.players[ME].spur = Sim.RULES.behind.most;

    expect(due(s)).toEqual(['behind']);
  });

  test('a wall holds up a wagon of ours, and only of ours', () => {
    const s = emptyWar();
    addBase(s, ME);
    addBase(s, RED);
    s.drops.push({ id: 1, k: 'wagon', x: 300, y: 300, at: 0, capBy: ME, cap: 0, bar: 7 });

    expect(due(s)).toEqual(['bar']);
    expect(due(s, RED)).toEqual([]);
  });
});

describe('the notes that wait', () => {
  test.each([
    ['the first', [], 'wood', ['wood']],
    ['an ordinary one goes last', ['hill', 'river'], 'wood', ['hill', 'river', 'wood']],
    ['a crate goes next', ['hill', 'river'], 'crate', ['hill', 'crate', 'river']],
    ['so does a golden die', ['hill', 'river'], 'twice', ['hill', 'twice', 'river']],
    ['but not before the one that is up', ['hill'], 'siege', ['hill', 'siege']],
  ] as const)('%s', (_, waiting, note, order) => {
    expect(withNote(waiting, note)).toEqual(order);
  });
});

describe('what is left to the coach', () => {
  test('nothing without one', () => {
    expect(isLeftToCoach(alone().s, 'crate')).toBe(false);
  });

  test('everything during the basics', () => {
    expect(isLeftToCoach(Coach.build({ seed: 1 }), 'wood')).toBe(true);
  });

  test('afterwards what one of the prompts is about, until that has been up', () => {
    const { s } = firstWar();
    expect(isLeftToCoach(s, 'crate')).toBe(true);

    s.coach.told.crate = 50;
    expect(isLeftToCoach(s, 'crate')).toBe(false);
  });

  test('and never what no prompt is about', () => {
    expect(isLeftToCoach(firstWar().s, 'wood')).toBe(false);
  });
});

describe('the line above the tray', () => {
  test.each([
    ['a note goes before a tip', 'wood', 2, false, NOTES.wood],
    ['otherwise the next tip', undefined, 2, false, TIPS[2]],
    ['nothing after the last tip', undefined, TIPS.length, false, undefined],
    ['nothing for whoever wants no more', undefined, 99, false, undefined],
    ['no tips in the first war', undefined, 0, true, undefined],
    ['but notes', 'wood', 0, true, NOTES.wood],
  ] as const)('%s', (_, note, tip, isFirstWar, hint) => {
    expect(hintFor(note, tip, isFirstWar)).toBe(hint);
  });
});
