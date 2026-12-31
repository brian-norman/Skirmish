// Which card comes up, and when it goes: a first war by script, one thing at a time. Whole ones are ../first-war.test.ts.
import { describe, expect, test } from 'vitest';
import * as Coach from '../../../src/coach.ts';
import type { CoachView } from '../../../src/coach.ts';
import { baseOf, FOE, firstBarracks, ME } from '../../../src/coach/finding.ts';
import * as Sim from '../../../src/sim.ts';
import type { CoachedWar, Drop } from '../../../src/sim.ts';

const view = (s: CoachedWar, more: Partial<CoachView> = {}): CoachView => ({
  ...{ s, sel: 0, busy: false, touch: true, foe: 'Yellow', wait: 0, looked: false },
  ...more,
});
/** The id of the card that is up now. */
const card = (s: CoachedWar, more: Partial<CoachView> = {}) => Coach.next(s, view(s, more))?.id ?? null;

const go = (s: CoachedWar, x: number, y: number) => Sim.apply(s, ME, ['go', x, y, '*']);
const stop = (s: CoachedWar) => s.troops.forEach((troop) => (troop.moving = false));

/** The war after the basics, with an empty tray, so that no cue about it comes up. */
function atWar(): CoachedWar {
  const s = Coach.build({ again: true });
  s.players[ME].inv = { barracks: 0, castle: 0, wall: 0, strike: 0 };
  return s;
}

describe('the basics', () => {
  test('come one after the other, each once the one before is done', () => {
    const s = Coach.build();

    expect(card(s)).toBe('gather');
    expect(card(s), 'and stay until then').toBe('gather');
    expect(card(s, { sel: 5, busy: true }), 'while the finger is down').toBe('gather');
    expect(card(s, { sel: 5 })).toBe('send');

    go(s, ...s.coach.post);
    expect(card(s)).toBe('hold');

    firstBarracks(s).o = ME;
    expect(card(s)).toBe('holdWell');
    expect(card(s), 'which waits for its button').toBe('holdWell');
    Coach.skip(s);
    expect(card(s)).toBe('build');

    s.players[ME].inv.barracks = 0;
    expect(card(s)).toBe('buildWell');
    Coach.skip(s);
    expect(card(s, { looked: true, wait: 3 })).toBe('look');
    expect(card(s, { looked: true, wait: 7 })).toBe('lookWell');

    expect(Coach.learning(s)).toBe(true);
    Coach.skip(s);
    expect(Coach.learning(s)).toBe(false);
    expect(card(s), 'then there is quiet for a while').toBeNull();
  });

  test('wait until there was time to read', () => {
    const s = Coach.build();

    expect(card(s, { sel: 5, unread: true })).toBe('gather');
    expect(card(s, { sel: 5 })).toBe('send');
  });

  test('can all be skipped at once', () => {
    const s = Coach.build();

    Coach.skip(s);

    expect(Coach.learning(s)).toBe(false);
  });
});

describe('the cues', () => {
  const underAttack = (s: CoachedWar) => (baseOf(s, ME).capBy = FOE);

  test('the most important comes up first, and the next after some quiet', () => {
    const s = atWar();
    s.players[ME].inv.castle = 1;
    s.players[ME].kills = 1;

    expect(card(s)).toBe('dice');
    s.t = 5.1; // it had its time
    expect(card(s)).toBeNull();
    s.t = 15;
    expect(card(s), 'not yet').toBeNull();
    s.t = 15.1;
    expect(card(s)).toBe('castle');
  });

  test('it points at one place for as long as it is up', () => {
    const s = atWar();
    s.players[ME].inv.castle = 1;
    const first = Coach.next(s, view(s))!.mark!(view(s));

    const { at } = first[0];
    Sim.addTroop(s, ME, at![0], at![1]);

    expect(Coach.next(s, view(s))!.mark!(view(s))).toEqual(first);
    expect(s.coach.at).toEqual(at);
  });

  test('it goes once it is followed, and the tray it began with tells', () => {
    const s = atWar();
    s.players[ME].inv.castle = 2;
    expect(card(s)).toBe('castle');

    Sim.place(s, ME, 'castle', ...(s.coach.at as [number, number]));

    expect(card(s)).toBeNull();
    expect(s.coach.told.castle).toBe(s.t);
  });

  test('trouble cuts another short, and that may come back', () => {
    const s = atWar();
    s.players[ME].inv.castle = 1;
    expect(card(s)).toBe('castle');

    underAttack(s);
    expect(card(s)).toBe('home');
    baseOf(s, ME).capBy = Sim.NOBODY;
    expect(card(s)).toBeNull();

    expect(s.coach.told.castle).toBeUndefined();
    s.t += 10;
    expect(card(s)).toBe('castle');
  });

  test('the same one waits half a minute before it comes back', () => {
    const s = atWar();
    underAttack(s);
    expect(card(s)).toBe('home');
    Coach.skip(s);

    s.t = 30;
    expect(card(s)).not.toBe('home');
    s.t = 30.1;
    expect(card(s)).toBe('home');
  });

  test('one that says a thing once never does', () => {
    const s = atWar();
    s.players[ME].kills = 1;
    expect(card(s)).toBe('dice');
    Coach.skip(s);

    s.t = 1000;

    expect(card(s)).not.toBe('dice');
  });

  test('nobody is told to go where they are going', () => {
    const s = atWar();
    expect(card(s)).toBe('grey');
    const again = atWar();
    go(again, ...again.coach.post);
    stop(again);

    expect(card(again)).toBeNull();
  });

  const crate: Drop = { id: 900, k: 'rush', x: 600, y: 600, at: 9, capBy: -1, cap: 0 };
  test.each([
    ['home', (s: CoachedWar) => underAttack(s)],
    ['win', (s: CoachedWar) => (baseOf(s, FOE).capBy = ME)],
    ['strike', (s: CoachedWar) => (s.players[ME].inv.strike = 1)],
    ['siege', (s: CoachedWar) => (s.drops = [{ ...crate, k: 'siege' }])],
    ['crate', (s: CoachedWar) => (s.drops = [crate])],
    ['more', (s: CoachedWar) => (s.players[ME].inv.barracks = 1)],
    ['gate', (s: CoachedWar) => (s.troops[0].wall = s.walls[0].id)],
    ['attack', (s: CoachedWar) => Object.assign(s, { day: 1, troops: s.troops.filter((t) => t.o === ME) })],
  ] as [string, (s: CoachedWar) => unknown][])(
    '%s comes up when there is something to use it on',
    (id, happen) => {
      const s = atWar();
      while (s.troops.filter((troop) => troop.o === ME).length < 25) Sim.addTroop(s, ME, 240, 640);

      happen(s);

      expect(card(s)).toBe(id);
    },
  );

  test('there are none once a base has fallen', () => {
    const s = atWar();
    underAttack(s);
    s.structs = s.structs.filter((struct) => struct !== baseOf(s, FOE));

    expect(card(s)).toBeNull();
  });
});

describe('the page', () => {
  test('shows a part of the screen once it is needed', () => {
    const s = Coach.build();
    const shown = () => Object.entries(Coach.screen(s)).flatMap(([part, on]) => (on ? [part] : []));

    expect(shown()).toEqual([]);
    s.coach.i = 1;
    expect(shown()).toEqual(['all']);
    s.coach.i = 3;
    expect(shown()).toEqual(['all', 'barracks']);
    s.coach.i = 4;
    expect(shown()).toEqual(['all', 'barracks', 'powers']);
    s.coach.i = 5;
    expect(shown()).toEqual(['all', 'barracks', 'powers', 'date']);
    s.day = 1;
    expect(shown()).toEqual(['all', 'barracks', 'powers', 'date', 'castle', 'wall']);
  });

  test('slows the war down for the first days, and more for what is urgent', () => {
    const s = Coach.build();
    expect(Coach.pace(s)).toBe(1);

    s.coach.i = Coach.BASICS.length;
    expect(Coach.pace(s)).toBe(0.7);
    s.coach.now = 'raid';
    expect(Coach.pace(s)).toBe(0.45);
    s.coach.now = null;
    s.day = 3;
    expect(Coach.pace(s)).toBe(1);
  });
});
