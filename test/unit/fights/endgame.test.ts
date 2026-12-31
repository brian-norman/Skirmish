// The endgame: when it comes, faster takeovers, crumbling walls, and giving up. The siege crate is in siege-crate.test.ts.
import './other-rules.ts';
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import { baseOf, ofKind, run, savedAndLoaded, SECOND } from '../../support/staged-war.ts';
import { makeScriptedMission } from '../sim/phases/field.ts';
import { addSquad, beginEndgame, warOnDay } from './endgame-war.ts';

const { RULES, NOBODY } = Sim;
const FINAL = RULES.final;

describe('it begins', () => {
  test.each([
    { why: 'too early with two sides', players: 2, day: FINAL.from - 1, isMission: false },
    { why: 'too early with three', players: 3, day: FINAL.late - 1, isMission: false },
    { why: 'at any time in the campaign', players: 2, day: FINAL.from + 3, isMission: true },
  ])('not $why', ({ players, day, isMission }) => {
    const s = warOnDay(day, { players });
    if (isMission) makeScriptedMission(s);

    run(s, 2);

    expect(s.final).toBeNull();
  });

  test.each([
    { sides: 'two sides left', players: 2, day: FINAL.from, teams: undefined },
    { sides: 'two teams left', players: 4, day: FINAL.from, teams: [0, 0, 1, 1] },
    // So that no stand-off lasts.
    { sides: 'three sides, later', players: 3, day: FINAL.late, teams: undefined },
    { sides: 'five sides, later', players: 5, day: FINAL.late, teams: undefined },
    { sides: 'eight sides, later', players: 8, day: FINAL.late, teams: undefined },
  ])('once, with $sides', ({ players, day, teams }) => {
    const s = warOnDay(day, { players, teams });

    const happened = run(s, 2);

    expect(s.final).not.toBeNull();
    expect(ofKind(happened, 'final')).toHaveLength(1);
    expect(s.players.filter((player) => !player.alive)).toEqual([]);
  });

  test('in a war that was saved before there was one', () => {
    const saved: Sim.SavedState = savedAndLoaded(warOnDay(FINAL.from + 4));
    delete saved.final;
    delete saved.siegeAt;

    const s = Sim.fit(saved);
    expect(s.final).toBeNull();
    run(s, 2);

    expect(s.final).not.toBeNull();
  });

  test('for everyone alike: players who disagree about it notice', () => {
    const s = warOnDay(FINAL.from + 4);
    const before = Sim.mark(s);

    s.final = 1;

    expect(Sim.mark(s)).not.toBe(before);
  });
});

describe('taking a base', () => {
  /** Forty of player 0 stand at the base of player 1, which has no walls. */
  function takeBase({ isFinal = false, hasSiegePower = false }) {
    const s = warOnDay(1);
    const base = baseOf(s, 1);
    if (isFinal) {
      s.final = s.t;
      s.siegeAt = 1e9;
    }
    if (hasSiegePower) s.players[0].siege = 1e9;
    s.walls = [];
    base.spawn = 0;
    addSquad(s, 0, 40, [base.x - 30, base.y - 40]);
    let steps = 0;
    const happened = run(s, 30, () => {
      steps++;
      return base.o === 0;
    });
    const trained = ofKind(happened, 'spawn').filter((event) => event.id === base.id).length;
    return { seconds: steps / SECOND, trained };
  }

  test('goes faster in the endgame', () => {
    const usual = takeBase({}).seconds;

    expect(Math.abs(usual / takeBase({ isFinal: true }).seconds - FINAL.capture)).toBeLessThan(0.1);
  });

  test.each([
    { when: 'before the endgame', isFinal: false },
    { when: 'in the endgame', isFinal: true },
  ])('stops it training $when', ({ isFinal }) => {
    expect(takeBase({ isFinal }).trained).toBe(0);
  });

  // Or nobody could come home in time.
  test('goes no faster with siege power', () => {
    const usual = takeBase({ isFinal: true }).seconds;

    expect(Math.abs(takeBase({ isFinal: true, hasSiegePower: true }).seconds - usual)).toBeLessThan(0.1);
  });

  test('is remembered by whoever lost their last one', () => {
    const s = warOnDay(1, { players: 3 });
    const base = baseOf(s, 1);
    s.walls = [];
    addSquad(s, 2, 40, [base.x - 30, base.y - 40]);

    run(s, 30, () => !s.players[1].alive);

    expect(s.players[1]).toMatchObject({ alive: false, by: 2 });
    expect(s.players[0].by).toBe(NOBODY);
  });
});

test('walls crumble in two dawns, and nobody is given more', () => {
  const s = beginEndgame();
  const wallsToBuild = s.players[0].inv.wall;
  const standing = s.walls.length;
  const goThroughDawn = () => {
    s.t = (s.day + 1) * RULES.daySeconds - 0.01;
    return run(s, 0.1);
  };

  goThroughDawn();
  expect(s.walls).toHaveLength(standing);
  expect(new Set(s.walls.map((wall) => wall.hp))).toEqual(new Set([RULES.wall.hp - FINAL.wear]));
  const broken = ofKind(goThroughDawn(), 'break');

  expect(broken).toHaveLength(standing);
  expect(s.walls).toEqual([]);
  expect(s.players[0].inv.wall).toBe(wallsToBuild);
});

describe('giving up', () => {
  test('is not allowed before the endgame', () => {
    const s = warOnDay(FINAL.from);

    expect(Sim.apply(s, 0, ['yield'])).toBeNull();
    expect(s.players[0].alive).toBe(true);
  });

  test('ends a duel, once', () => {
    const s = beginEndgame();
    s.ev.length = 0;

    expect(Sim.apply(s, 0, ['yield'])).toBe(true);
    expect(Sim.apply(s, 1, ['yield'])).toBeNull();

    expect(s.over).toBe(1);
    expect(ofKind(s.ev, 'out')).toEqual([expect.objectContaining({ who: 0, gave: true })]);
  });

  test('leaves the others fighting on, and whoever falls first comes last', () => {
    const s = beginEndgame({ players: 4 }, FINAL.late);

    expect(Sim.apply(s, 2, ['yield'])).toBe(true);
    expect(s.over).toBeNull();
    expect(s.final).not.toBeNull();
    expect(s.players.map((player) => player.alive)).toEqual([true, true, false, true]);

    Sim.apply(s, 0, ['yield']);
    expect(s.players.map((player) => player.place)).toEqual([3, undefined, 4, undefined]);
  });

  test("is nobody else's doing", () => {
    const s = beginEndgame({ players: 3 }, FINAL.late);

    Sim.apply(s, 0, ['yield']);

    expect(s.players[0]).toMatchObject({ alive: false, by: NOBODY });
  });

  test('leaves the rest of a team fighting on, until the last of them gives up', () => {
    const s = beginEndgame({ players: 4, teams: [0, 0, 1, 1] });
    addSquad(s, 0, 5, [300, 300]);

    Sim.apply(s, 0, ['yield']);
    expect(s.over).toBeNull();
    expect(s.players.map((player) => player.alive)).toEqual([false, true, true, true]);
    expect(Sim.troopCount(s, 0)).toBe(0);
    expect(s.structs.filter((struct) => struct.o === 0)).toEqual([]);

    run(s, 5);
    Sim.apply(s, 1, ['yield']);
    expect(s.over).not.toBeNull();
    expect(Sim.ally(s, s.over!, 2)).toBe(true);
  });
});
