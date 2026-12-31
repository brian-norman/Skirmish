// What is counted while a war goes on (src/stats/tally.ts).
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { DuelSide, GameEvent, State } from '../../../src/sim.ts';
import { countFrame, newTally, noteOrder, notePick, progress } from '../../../src/stats/tally.ts';
import { emptyWar, teamWar } from '../sim/small-war.ts';

const ME = 0;
const RIVAL = 1;
const THIRD = 2;
const FRAME = 1 / 60;

const addTroops = (s: State, owner: number, count: number) => {
  for (let i = 0; i < count; i++) Sim.addTroop(s, owner, 100 + i * 10, 100 + owner * 100);
};
/** A frame at this moment of the war, in which this happened. */
function frame(s: State, tally: ReturnType<typeof newTally>, t: number, ...events: GameEvent[]) {
  s.t = t;
  s.ev = events;
  countFrame(tally, s, ME, FRAME);
}
const place = { x: 0, y: 0 };
const side = (who: number): DuelSide => [who, 6, 0, 1];
const duel = (a: number, b: number): GameEvent => ({
  k: 'duel',
  ...place,
  a: side(a),
  b: side(b),
  ux: 1,
  uy: 0,
  w: 0,
  trump: false,
});
const fall = (owner: number): GameEvent => ({ k: 'die', ...place, o: owner });
const capture = (taker: number, was: number): GameEvent => ({
  k: 'take',
  ...place,
  id: 1,
  o: taker,
  was,
  b: 'barracks',
  prize: 0,
});
const crate = (opener: number, from: number): GameEvent => ({
  k: 'open',
  ...place,
  o: opener,
  kind: 'turncoat',
  n: 3,
  from,
});
const dawn = (day: number): GameEvent => ({ k: 'day', day });
const knockOut = (who: number, by: number, gave = false): GameEvent => ({
  k: 'out',
  ...place,
  who,
  by,
  gave,
});

describe('every frame', () => {
  test('adds the real time and takes the clock of the war', () => {
    const s = emptyWar();
    const tally = newTally(s);

    frame(s, tally, 10.9);
    countFrame(tally, s, ME, 0.5);
    countFrame(tally, s, ME, 0);

    expect(tally.played).toBeCloseTo(0.5 + FRAME);
    expect(tally.seconds).toBe(10);
  });

  test('counts rival sides, not rivals', () => {
    const s = teamWar(0, 0, 1, 1, 2);
    const tally = newTally(s);
    frame(s, tally, 1);
    expect(tally.foes).toBe(2);

    s.players[4].alive = false;
    frame(s, tally, 2);
    expect(tally.foes).toBe(1);
  });

  test('says of what kind the rivals are, never who', () => {
    const s = emptyWar(4);
    s.players[1].temper = 'raider';
    s.players[2].mind = 'magpie';
    s.players[3].name = 'Alice';
    const tally = newTally(s);

    frame(s, tally, 1);

    expect(tally.tempers).toBe('raider,magpie,person');
  });
});

describe('dead air', () => {
  test.each([
    { what: 'a clash of theirs', event: duel(ME, RIVAL) },
    { what: 'a clash that comes to them', event: duel(RIVAL, ME) },
    { what: 'a troop of theirs falls', event: fall(ME) },
    { what: 'they take a building', event: capture(ME, RIVAL) },
    { what: 'they lose one', event: capture(RIVAL, ME) },
    { what: 'they open a crate', event: crate(ME, Sim.NOBODY) },
    { what: 'their troops change sides', event: crate(RIVAL, ME) },
  ])('ends when $what', ({ event }) => {
    const s = emptyWar(3);
    const tally = newTally(s);

    frame(s, tally, 20, event);

    expect(tally).toMatchObject({ quiet: 20, last: 20 });
  });

  test.each([
    { what: 'others clash', event: duel(RIVAL, THIRD) },
    { what: 'a troop of somebody else falls', event: fall(RIVAL) },
    { what: 'others take from each other', event: capture(RIVAL, THIRD) },
    { what: 'somebody else opens a crate', event: crate(RIVAL, THIRD) },
    { what: 'a morning comes', event: dawn(1) },
  ])('goes on when $what', ({ event }) => {
    const s = emptyWar(3);
    const tally = newTally(s);

    frame(s, tally, 20, event);

    expect(tally).toMatchObject({ quiet: 0, last: 0 });
    expect(progress(tally, s, ME).quiet).toBe(20);
  });

  test('is only what lasts fifteen seconds', () => {
    const s = emptyWar();
    const tally = newTally(s);

    frame(s, tally, 14.5, fall(ME));
    frame(s, tally, 29.5, fall(ME));
    frame(s, tally, 40, fall(ME));

    expect(tally.quiet).toBeCloseTo(15);
  });
});

describe('who beat them', () => {
  function beatAfter(event: GameEvent) {
    const s = emptyWar(3);
    s.players[RIVAL].temper = 'warlord';
    const tally = newTally(s);
    frame(s, tally, 1, event);
    return progress(tally, s, ME).beat;
  }

  test('is the kind of rival who took their last base', () => {
    expect(beatAfter(knockOut(ME, RIVAL))).toBe('warlord');
  });

  test('is nobody when they gave up', () => {
    expect(beatAfter(knockOut(ME, RIVAL, true))).toBeNull();
  });

  test('is nobody when somebody else is out', () => {
    expect(beatAfter(knockOut(THIRD, RIVAL))).toBeNull();
  });
});

describe('down to two', () => {
  test('is told once, with the troops of both', () => {
    const s = emptyWar(3);
    addTroops(s, ME, 4);
    addTroops(s, THIRD, 7);
    const tally = newTally(s);
    frame(s, tally, 50);
    expect(tally.two).toBeUndefined();

    s.players[RIVAL].alive = false;
    frame(s, tally, 61.5);
    addTroops(s, ME, 1);
    frame(s, tally, 70);

    expect(tally.two).toBe('61.4.7');
  });

  test('says nothing in a war of two', () => {
    const s = emptyWar(2);
    const tally = newTally(s);

    frame(s, tally, 1);

    expect(tally.two).toBeUndefined();
  });

  test('says nothing when a friend is the other', () => {
    const s = teamWar(0, 0, 1);
    s.players[2].alive = false;
    const tally = newTally(s);

    frame(s, tally, 1);

    expect(tally.two).toBeUndefined();
  });
});

describe('the story', () => {
  test('tells at each dawn what everyone has, this person first', () => {
    const s = emptyWar(2);
    addTroops(s, ME, 1);
    addTroops(s, RIVAL, 36);
    Sim.addStruct(s, 'base', RIVAL, 700, 300);
    Sim.addStruct(s, 'barracks', RIVAL, 700, 500);
    Sim.addStruct(s, 'castle', ME, 200, 500);
    const tally = newTally(s);
    s.day = 1;

    s.ev = [dawn(1)];
    countFrame(tally, s, RIVAL, FRAME);

    expect(tally.story).toEqual(['10.1.1.0,1.0.0.1']);
  });

  test('leaves a dawn empty that was missed', () => {
    const s = emptyWar(2);
    const tally = newTally(s);
    s.day = 3;

    frame(s, tally, 1, dawn(3));

    expect(progress(tally, s, ME).story).toBe(';;0.0.0.0,0.0.0.0');
  });

  test('is not told in teams', () => {
    const s = teamWar(0, 1);
    const tally = newTally(s);
    s.day = 1;

    frame(s, tally, 1, dawn(1));

    expect(tally.story).toEqual([]);
  });

  test('ends after forty days, and is never longer than is stored', () => {
    const s = emptyWar(8);
    const tally = newTally(s);
    for (let day = 1; day <= 45; day++) {
      s.day = day;
      frame(s, tally, day, dawn(day));
    }

    expect(tally.story).toHaveLength(40);
    expect(progress(tally, s, ME).story.length).toBeLessThanOrEqual(3000);
  });
});

describe('morning cards', () => {
  test('are two letters each', () => {
    const tally = newTally(emptyWar());

    notePick(tally, 'barracks', 'castle');
    notePick(tally, 'strike', 'wall');

    expect(tally.picks).toBe('bcsw');
  });

  test('are kept for forty mornings', () => {
    const tally = newTally(emptyWar());

    for (let i = 0; i < 50; i++) notePick(tally, 'wall', 'castle');

    expect(tally.picks).toHaveLength(80);
  });
});

describe('orders', () => {
  test('are none before the first, and then counted', () => {
    const s = emptyWar();
    const tally = newTally(s);
    expect(progress(tally, s, ME).acts).toBe(0);

    noteOrder(tally);
    noteOrder(tally);

    expect(progress(tally, s, ME).acts).toBe(2);
  });
});

describe('how they stand', () => {
  test('is their troops and those of the strongest rival, not of a friend or of nobody', () => {
    const s = teamWar(0, 1, 0, 1);
    [2, 3, 9, 5].forEach((count, owner) => addTroops(s, owner, count));
    addTroops(s, Sim.NOBODY, 12);

    expect(progress(newTally(s), s, ME).stand).toBe('2.5');
    expect(progress(newTally(s), s, RIVAL).stand).toBe('3.9');
  });
});
