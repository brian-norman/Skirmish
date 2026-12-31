// What the hard computer does with its castles, outposts and crates, in staged scenes. The campaign's rivals do none of it.
import './other-rules.ts';
import { afterEach, beforeEach, describe, expect, test } from 'vitest';
import * as AI from '../../../src/ai.ts';
import * as Sim from '../../../src/sim.ts';
import type { DropKind, PlayerId, Point, State } from '../../../src/sim.ts';
import {
  addCopies,
  addLandedDrop,
  addQuietBuilding,
  baseOf,
  inRows,
  keepOnlyBases,
  levelWar,
  NEVER_TRAINS,
  run,
  send,
  STEP,
  troopsOf,
} from '../../support/staged-war.ts';
import { makeScriptedMission } from '../sim/phases/field.ts';

const COMPUTER = 0;
const RIVAL = 1;

/** A level plain on which player 0 is a computer and everybody else does nothing. */
function plainWithOneComputer(players: number, seed: number) {
  const s = levelWar({ players, seed, shape: 'plains', climate: 'meadow' });
  for (const player of s.players) player.ai = player.id === COMPUTER;
  return s;
}
const letItPlay = (s: State, seconds: number, level: string) =>
  run(s, seconds, () => {
    AI.step(s, STEP, level);
  });
/** From its base towards the middle of the map, to the left (-1) or to the right (1). */
const inwardsOf = (s: State) => (baseOf(s, COMPUTER).x < s.w / 2 ? 1 : -1);

describe('with a castle as an outpost, and a barracks to build', () => {
  const EIGHT_SEEDS = [1, 2, 3, 4, 5, 6, 7, 8];
  /** How many it leaves at an outpost. */
  const GUARDS = AI.LEVELS.hard.keep!;

  interface Setting {
    players: number;
    level: string;
    /** It has the mind of this character, in the campaign. */
    mind?: string;
  }
  /** What it has done after nine seconds. */
  function playOutpost({ players, level, mind }: Setting, seed: number) {
    const s = plainWithOneComputer(players, seed);
    if (mind) {
      s.players[COMPUTER].mind = mind;
      makeScriptedMission(s);
    }
    keepOnlyBases(s);
    const base = baseOf(s, COMPUTER);
    const castle = Sim.addStruct(s, 'castle', COMPUTER, base.x + inwardsOf(s) * 230, base.y);
    s.players[COMPUTER].inv = { barracks: 1, castle: 0, wall: 0, strike: 0 };
    letItPlay(s, 9, level);

    const built = s.structs.find((struct) => struct.k === 'barracks' && struct.o === COMPUTER);
    const fromCastle = (x: number, y: number) => Math.hypot(x - castle.x, y - castle.y);
    const guards = troopsOf(s, COMPUTER).filter((troop) => fromCastle(troop.tx, troop.ty) < 90);
    return {
      hasBuilt: !!built,
      isUnderCastle: !!built && fromCastle(built.x, built.y) < Sim.RULES.castle.aura,
      isGuarded: guards.length >= GUARDS,
    };
  }
  const playEight = (setting: Setting) => EIGHT_SEEDS.map((seed) => playOutpost(setting, seed));
  const countUnderCastle = (level: string) => {
    let count = 0;
    for (let seed = 1; seed <= 40; seed++) {
      if (playOutpost({ players: 3, level }, seed).isUnderCastle) count++;
    }
    return count;
  };

  test('it always builds', () => {
    expect(playEight({ players: 3, level: 'hard' }).filter((outcome) => !outcome.hasBuilt)).toEqual([]);
  });

  // Now and then chance puts one elsewhere, so this takes many wars.
  test('it builds under its castle, more often than the normal computer', () => {
    const hard = countUnderCastle('hard');

    expect(hard).toBeGreaterThanOrEqual(32);
    expect(countUnderCastle('normal')).toBeLessThan(hard * 0.8);
  });

  test('it leaves a few there while a third side could walk in', () => {
    expect(playEight({ players: 3, level: 'hard' }).filter((outcome) => !outcome.isGuarded)).toEqual([]);
  });

  test('it does not always do so in a duel', () => {
    const duels = playEight({ players: 2, level: 'hard' });
    expect(duels.filter((outcome) => outcome.isGuarded).length).toBeLessThan(EIGHT_SEEDS.length);
  });

  test('characters of the campaign keep their own ways', () => {
    const wars = playEight({ players: 3, level: 'hard', mind: 'mason' });

    expect(wars.filter((outcome) => outcome.isUnderCastle).length).toBeLessThan(EIGHT_SEEDS.length);
    expect(wars.filter((outcome) => outcome.isGuarded).length).toBeLessThan(EIGHT_SEEDS.length);
  });
});

// `tally`: a few raiders at an outpost do not empty the base, and a crate that more rivals are making for is left to them.
describe('counting who is already on the way', () => {
  const COUNTING = 'trial with counting';
  const NOT_COUNTING = 'trial without counting';

  beforeEach(() => {
    const plain = { ...AI.LEVELS.hard, guard: 0, keep: 0, temper: false };
    AI.MINDS[COUNTING] = { ...plain, tally: true };
    AI.MINDS[NOT_COUNTING] = { ...plain, tally: false };
  });
  afterEach(() => {
    delete AI.MINDS[COUNTING];
    delete AI.MINDS[NOT_COUNTING];
  });

  /** Only the computer has anything: its base, which trains nobody. */
  function loneBase(mind: string) {
    const s = plainWithOneComputer(3, 5);
    const [model] = s.troops;
    s.walls = [];
    s.troops = [];
    for (const player of s.players) player.inv = { barracks: 0, castle: 0, wall: 0, strike: 0 };
    s.players[COMPUTER].mind = mind;
    const base = baseOf(s, COMPUTER);
    s.structs = [base];
    base.spawn = NEVER_TRAINS;
    const place = (owner: PlayerId, count: number, at: Point) =>
      addCopies(s, model, owner, inRows(count, at, 6), { moving: false });
    return { s, base, inwards: inwardsOf(s), place };
  }
  const goingTo = (s: State, x: number, y: number) =>
    troopsOf(s, COMPUTER).filter((troop) => troop.moving && Math.hypot(troop.tx - x, troop.ty - y) < 40);

  /** How many of forty it sends to an outpost with five raiders. */
  function sendAgainstFive(mind: string) {
    const { s, base, inwards, place } = loneBase(mind);
    const x = base.x + inwards * 420;
    addQuietBuilding(s, 'barracks', COMPUTER, [x, base.y]);
    place(COMPUTER, 40, [base.x - 30, base.y - 40]);
    place(RIVAL, 5, [x + inwards * 110, base.y]);
    letItPlay(s, 5, 'hard');
    return goingTo(s, x, base.y).length;
  }

  test('it sends no more than it takes against a few raiders', () => {
    const counting = sendAgainstFive(COUNTING);

    expect(counting).toBeGreaterThanOrEqual(5);
    expect(counting).toBeLessThanOrEqual(12);
    expect(sendAgainstFive(NOT_COUNTING)).toBeGreaterThan(counting * 1.5);
  });

  /** Does it go for a crate that so many rivals are making for? */
  function goesForCrate(mind: string, kind: DropKind, own: number, rivals: number) {
    const { s, base, inwards, place } = loneBase(mind);
    const crate: Point = [base.x + inwards * 300, base.y];
    addLandedDrop(s, kind, crate);
    place(COMPUTER, own, [base.x, base.y + 50]);
    send(s, RIVAL, place(RIVAL, rivals, [crate[0] + inwards * 260, base.y]), crate);
    letItPlay(s, 2, 'hard');
    return goingTo(s, ...crate).length > 0;
  }

  test.each<{ what: string; mind: string; kind: DropKind; own: number; rivals: number; goes: boolean }>([
    {
      what: 'leaves a crate to a bigger crowd',
      mind: COUNTING,
      kind: 'reinforce',
      own: 12,
      rivals: 24,
      goes: false,
    },
    {
      what: 'goes for it when it does not count',
      mind: NOT_COUNTING,
      kind: 'reinforce',
      own: 12,
      rivals: 24,
      goes: true,
    },
    {
      what: 'leaves a siege crate it cannot take',
      mind: COUNTING,
      kind: 'siege',
      own: 30,
      rivals: 40,
      goes: false,
    },
    {
      what: 'goes for that too when it does not count',
      mind: NOT_COUNTING,
      kind: 'siege',
      own: 30,
      rivals: 40,
      goes: true,
    },
    {
      what: 'goes for a siege crate it can take',
      mind: COUNTING,
      kind: 'siege',
      own: 30,
      rivals: 8,
      goes: true,
    },
  ])('it $what', ({ mind, kind, own, rivals, goes }) => {
    expect(goesForCrate(mind, kind, own, rivals)).toBe(goes);
  });
});
