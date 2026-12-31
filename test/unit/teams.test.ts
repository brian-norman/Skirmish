// Wars in teams: the rules between teammates, then whole wars between computers.
import { beforeAll, describe, expect, test } from 'vitest';
import * as AI from '../../src/ai.ts';
import * as Sim from '../../src/sim.ts';
import type { PlayerId, Point, State } from '../../src/sim.ts';
import {
  addLandedDrop,
  addTroops,
  baseOf,
  emptyPlain,
  inRows,
  middleOf,
  ofKind,
  run,
  savedAndLoaded,
  STEP,
  troopsOf,
} from '../support/staged-war.ts';

const { RULES, NOBODY } = Sim;

// Who is who on the plain.
const WE = 0;
const MATE = 1;
const RIVAL = 2;
const OTHER_RIVAL = 3;

/** Bare ground with a base for each of us, where nobody trains troops. */
const plain = () => emptyPlain({ players: 4, seed: 11, teams: [0, 0, 1, 1] });

const addSquad = (s: State, owner: PlayerId, count: number, at: Point) =>
  addTroops(s, owner, inRows(count, at, 5));

describe('troops', () => {
  test('do not fight teammates, only rivals', () => {
    const s = plain();
    const [x, y] = middleOf(s);
    addSquad(s, WE, 10, [x, y]);
    addSquad(s, MATE, 10, [x + 6, y + 6]);
    run(s, 6);
    expect(Sim.troopCount(s, WE)).toBe(10);
    expect(Sim.troopCount(s, MATE)).toBe(10);

    addSquad(s, RIVAL, 10, [x + 3, y + 3]);
    run(s, 6);

    expect(s.troops.length).toBeLessThan(30);
  });

  /** Somebody walks at a wall of our teammate. Returns whether they get through, and how much of the wall is left. */
  function walkAtWallOfMate(owner: PlayerId) {
    const s = plain();
    const [x, y] = middleOf(s);
    const wall = Sim.addWall(s, MATE, x, y - 300, x, y + 300);
    const [walker] = addSquad(s, owner, 1, [x - 60, y]);
    Sim.order(s, owner, [walker.id], x + 60, y);
    run(s, 5);
    return { isThrough: walker.x > x + 30, hp: wall.hp };
  }

  test("walk through a teammate's wall and leave it whole", () => {
    expect(walkAtWallOfMate(WE)).toEqual({ isThrough: true, hp: RULES.wall.hp });
  });

  test("are stopped by a rival's wall", () => {
    expect(walkAtWallOfMate(RIVAL).isThrough).toBe(false);
  });

  test('see whoever a teammate sees', () => {
    const s = plain();
    const [x, y] = middleOf(s);
    s.woods = [[x, y, 60]];
    const [lurker] = addSquad(s, RIVAL, 1, [x, y]);
    run(s, 0.1);
    expect(Sim.hidden(s, lurker, WE)).toBe(true);

    const [scout] = addSquad(s, MATE, 1, [x + 40, y]);

    expect(Sim.hidden(s, lurker, WE)).toBe(false);
    expect(Sim.hidden(s, scout, WE)).toBe(false);
  });

  test("fight better near a teammate's castle", () => {
    const TIMES = 80;
    /** How often our twelve beat twelve rivals next to a castle: a share. */
    const winNextToCastleOf = (owner: PlayerId) => {
      let won = 0;
      for (let round = 0; round < TIMES; round++) {
        const s = plain();
        const [x, y] = middleOf(s);
        s.rng = round * 99 + 1;
        Sim.addStruct(s, 'castle', owner, x, y);
        addSquad(s, WE, 12, [x + 40, y]);
        addSquad(s, RIVAL, 12, [x + 40, y + 40]);
        run(s, 12);
        if (Sim.troopCount(s, WE) > Sim.troopCount(s, RIVAL)) won++;
      }
      return won / TIMES;
    };

    expect(winNextToCastleOf(MATE)).toBeGreaterThan(winNextToCastleOf(NOBODY) + 0.15);
  });

  test('go to help a teammate nearby when they are idle', () => {
    const s = plain();
    const [x, y] = middleOf(s);
    addSquad(s, WE, 8, [x, y]);
    addSquad(s, MATE, 10, [x + 130, y]);
    addSquad(s, RIVAL, 10, [x + 200, y]);
    let haveCome = false;

    run(s, 2, () => {
      haveCome ||= troopsOf(s, WE).some((troop) => troop.aid);
    });

    expect(haveCome).toBe(true);
  });
});

describe('buildings and crates', () => {
  test("nobody can take a teammate's base", () => {
    const s = plain();
    const base = baseOf(s, MATE);
    addSquad(s, WE, 12, [base.x + 30, base.y]);

    run(s, 25);

    expect(base).toMatchObject({ o: MATE, cap: 0 });
  });

  test('a teammate carries on a takeover, and a rival starts over', () => {
    const s = plain();
    const [x, y] = middleOf(s);
    const barracks = Sim.addStruct(s, 'barracks', NOBODY, x, y);
    addSquad(s, WE, 3, [x + 30, y]);
    run(s, 5);
    const reached = barracks.cap;
    expect(reached).toBeGreaterThan(0.3);

    s.troops = [];
    addSquad(s, MATE, 3, [x - 40, y]);
    run(s, 0.2);
    expect(barracks.capBy).toBe(MATE);
    expect(barracks.cap).toBeGreaterThanOrEqual(reached);

    s.troops = [];
    addSquad(s, RIVAL, 3, [x + 30, y]);
    run(s, 0.2);
    expect(barracks.capBy).toBe(RIVAL);
    expect(barracks.cap).toBeLessThan(0.1);
  });

  test('teammates share the ring of a crate, and whoever began gets what is in it', () => {
    const s = plain();
    const [x, y] = middleOf(s);
    const crate = addLandedDrop(s, 'strike', [x, y]);
    addSquad(s, MATE, 2, [x - 30, y]);
    run(s, 2);
    addSquad(s, WE, 2, [x + 20, y]);
    run(s, 1);
    expect(crate.mixed).toBe(false);
    expect(crate.capBy).toBe(MATE);
    expect(crate.cap).toBeGreaterThan(0.3);

    run(s, 6);

    expect(s.players.map((player) => player.inv.strike)).toEqual([0, 1, 0, 0]);
  });

  test('turncoats never come from a teammate, however strong', () => {
    const s = plain();
    const [x, y] = middleOf(s);
    addSquad(s, MATE, 40, [x + 200, y]);
    addSquad(s, RIVAL, 6, [x - 200, y]);
    addLandedDrop(s, 'turncoat', [x, y]);
    addSquad(s, WE, 2, [x, y]);

    const opened = ofKind(run(s, 8), 'open');

    expect(opened.map((event) => event.from)).toEqual([RIVAL]);
    expect(Sim.troopCount(s, MATE)).toBe(40);
  });
});

describe('the war', () => {
  test('goes on while a rival is left, and is won by the last team standing, the fallen too', () => {
    const s = plain();
    const takeBase = (owner: PlayerId, taker: PlayerId) => {
      const base = baseOf(s, owner);
      s.troops = [];
      addSquad(s, taker, 8, [base.x + 30, base.y]);
      run(s, 25);
    };

    takeBase(RIVAL, WE);
    expect(s.players[RIVAL].alive).toBe(false);
    expect(s.over).toBeNull();

    takeBase(MATE, OTHER_RIVAL);
    expect(s.players[MATE].alive).toBe(false);
    expect(s.over).toBeNull();

    // They have the base of our teammate too by now.
    takeBase(OTHER_RIVAL, WE);
    takeBase(OTHER_RIVAL, WE);
    expect(s.over).not.toBeNull();
    const winners = s.players.filter((player) => Sim.ally(s, s.over!, player.id));
    expect(winners.map((player) => player.id)).toEqual([WE, MATE]);
  });

  test('has no crown between two teams, and a strong teammate is no reason for a last stand', () => {
    const s = plain();
    s.t = RULES.crown.from + 1;
    const [ours, theirs] = [baseOf(s, WE), baseOf(s, MATE)];
    addSquad(s, WE, 60, [ours.x, ours.y + 60]);
    addSquad(s, MATE, 2, [theirs.x, theirs.y + 50]);

    run(s, 1.1);

    expect(s.crown).toBe(NOBODY);
    expect(s.players[MATE].stand).toBe(false);
    expect(s.players[RIVAL].stand).toBe(true);
  });
});

describe('the seats of two teams of three', () => {
  /** For each of many countries, in which direction from the middle everyone's base is. */
  let directions: number[][];

  beforeAll(() => {
    directions = Array.from({ length: 39 }, (_, i) => {
      const s = Sim.create({ players: 6, seed: i + 1, teams: [0, 1, 0, 1, 0, 1] });
      return s.players.map(({ id }) => {
        const base = baseOf(s, id);
        return Math.atan2((base.y - s.h / 2) / s.h, (base.x - s.w / 2) / s.w);
      });
    });
  });

  test('are next to those of teammates', () => {
    for (const angles of directions) {
      const seats = angles.map((angle, id) => ({ angle, team: id % 2 }));
      const teamsRound = seats.sort((a, b) => a.angle - b.angle).map((seat) => seat.team);
      const changes = teamsRound.filter((team, i) => team !== teamsRound[(i + 1) % 6]);
      expect(changes).toHaveLength(2);
    }
  });

  test('are all in different directions', () => {
    for (const angles of directions) {
      expect(new Set(angles.map((angle) => angle.toFixed(2))).size).toBe(6);
    }
  });
});

test('players who disagree about teams notice', () => {
  const s = Sim.create({ players: 4, seed: 3, teams: [0, 0, 1, 1] });
  const other = savedAndLoaded(s);

  other.players[1].team = 1;

  expect(Sim.mark(other)).not.toBe(Sim.mark(s));
});

test('a war that was saved before there were teams is everyone for themselves', () => {
  const saved: Sim.SavedState = savedAndLoaded(Sim.create({ players: 3, seed: 3 }));
  for (const player of saved.players) delete player.team;

  const s = Sim.fit(saved);

  expect(Sim.ally(s, 0, 1)).toBe(false);
  expect(Sim.ally(s, 2, 2)).toBe(true);
});

// N=6 plays more of them for each line-up.
test.each(['0011', '010101', '00011', '001122'])(
  'in whole wars of %s nobody strikes a teammate or takes their building',
  (line) => {
    const WARS = Number(process.env.N) || 2;
    const teams = Array.from(line, Number);
    const amongFriends: object[] = [];
    for (let i = 0; i < WARS; i++) {
      const seed = 500 + i * 31;
      const s = Sim.create({ players: teams.length, seed, human: false, teams });
      while (s.over === null && s.day < 20) {
        const happened = run(s, STEP);
        const blows = ofKind(happened, 'duel').filter(({ a, b }) => Sim.ally(s, a[0], b[0]));
        const takeovers = ofKind(happened, 'take').filter(({ o, was }) => was >= 0 && Sim.ally(s, o, was));
        amongFriends.push(...[...blows, ...takeovers].map((event) => ({ seed, time: s.t, event })));
        AI.step(s, STEP, 'normal');
      }
    }

    expect(amongFriends).toEqual([]);
  },
);
