// What dawn brings: two things to choose between, worn walls, and whole ones for whoever mends.
import './other-rules.ts';
import { beforeAll, describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { State } from '../../../src/sim.ts';
import {
  addCopies,
  baseOf,
  keepOnlyBases,
  levelWar,
  middleOf,
  ofKind,
  run,
  savedAndLoaded,
  STEP,
  stopTraining,
} from '../../support/staged-war.ts';
import { makeScriptedMission } from '../sim/phases/field.ts';

const { RULES } = Sim;

/** Goes on to the first moment of the next day. */
function goToDawn(s: State) {
  s.t = (s.day + 1) * RULES.daySeconds;
  s.ev.length = 0;
  Sim.step(s, STEP);
}

describe('the choice at dawn', () => {
  const WARS = 40;
  const DAYS = 10;
  const DEAD = 3;
  let wars: State[];

  beforeAll(() => {
    wars = Array.from({ length: WARS }, (_, i) => {
      const s = Sim.create({ players: 4, seed: i + 1, human: false });
      s.nextDrop = 1e9;
      s.troops = [];
      s.players[DEAD].alive = false;
      return s;
    });
  });

  /** Looks at every morning of ten days in forty wars. `announced`: what was said the day before, null on the first. */
  function onEveryMorning(check: (s: State, announced: State['morrow']) => void) {
    for (const war of wars) {
      const s = structuredClone(war);
      for (let day = 0; day < DAYS; day++) {
        const announced = s.morrow;
        goToDawn(s);
        check(s, announced);
      }
    }
  }

  test('is between the same two things for everyone alive', () => {
    onEveryMorning((s) => {
      const [first, second, third] = s.players.map((player) => player.offer);
      expect(first).toHaveLength(2);
      expect(first![0]).not.toBe(first![1]);
      expect(second).toEqual(first);
      expect(third).toEqual(first);
    });
  });

  test('is what was announced the day before', () => {
    let mornings = 0;
    onEveryMorning((s, announced) => {
      if (!announced) return;
      mornings++;
      expect(s.players[0].offer).toEqual(announced);
    });
    expect(mornings).toBe(WARS * (DAYS - 1));
  });

  test('is not given to the dead', () => {
    onEveryMorning((s) => expect(s.players[DEAD].offer).toBeNull());
  });

  test("is everyone's own: when one has chosen, the others still can, and tomorrow stays as announced", () => {
    onEveryMorning((s) => {
      const [, second, third] = s.players.map((player) => player.offer);
      const before = structuredClone({ second, third, tomorrow: s.morrow });

      Sim.choose(s, 0, 0);

      expect(s.players[0].offer).toBeNull();
      expect(s.players[1].offer).toBe(second);
      expect({ second, third, tomorrow: s.morrow }).toEqual(before);
    });
  });

  test('is in the fingerprint a day ahead, so players who disagree about tomorrow notice', () => {
    onEveryMorning((s) => {
      const mark = Sim.mark(s);
      const { morrow } = s;
      s.morrow = [morrow![1], morrow![0]];

      expect(Sim.mark(s)).not.toBe(mark);

      s.morrow = morrow;
    });
  });

  test('has an airstrike in it on about one day in four', () => {
    let mornings = 0;
    let withStrike = 0;
    onEveryMorning((s) => {
      mornings++;
      if (s.players[0].offer!.includes('strike')) withStrike++;
    });

    expect(withStrike / mornings).toBeGreaterThan(0.17);
    expect(withStrike / mornings).toBeLessThan(0.33);
  });

  /** A war on its second day, from before tomorrow's choice was announced. */
  function loadOldWar() {
    const saved: Sim.SavedState = savedAndLoaded(Sim.create({ players: 4, seed: 3 }));
    saved.t = 50;
    saved.day = 1;
    delete saved.morrow;
    return Sim.fit(saved);
  }
  /** That war two mornings later. */
  function goOnWithOldWar() {
    const s = loadOldWar();
    goToDawn(s);
    goToDawn(s);
    return s;
  }

  test('comes in a war that was saved before tomorrow was announced, and alike for everyone who loads it', () => {
    expect(loadOldWar().morrow).toBeNull();

    const s = goOnWithOldWar();

    for (const player of s.players) expect(player.offer).toHaveLength(2);
    expect(s.morrow).toHaveLength(2);
    expect(Sim.mark(goOnWithOldWar())).toBe(Sim.mark(s));
  });

  test('is what was announced also when the war was saved in between', () => {
    const s = goOnWithOldWar();
    const loaded = Sim.fit(savedAndLoaded(s));

    goToDawn(loaded);

    expect(loaded.players[0].offer).toEqual(s.morrow);
  });
});

// Before the endgame they lose a third of their strength at dawn.
describe('walls at dawn', () => {
  const { hp: WHOLE, wear: WEAR } = RULES.wall;

  /** So many dawns in a war with a gate round every base, and one wall of player 0 in the middle of the map. */
  function goThroughDawns(count: number, change?: (s: State) => void, teams?: number[]) {
    const s = levelWar({ players: teams ? 4 : 2, seed: 7, teams });
    s.troops = [];
    stopTraining(s);
    const wallsInGates = s.walls.length;
    const [x, y] = middleOf(s);
    const inTheOpen = Sim.addWall(s, 0, x - 20, y, x + 20, y);
    change?.(s);
    const brokenAtDawn: number[] = [];
    for (let i = 0; i < count; i++) {
      s.t = (s.day + 1) * RULES.daySeconds - 0.01;
      brokenAtDawn.push(ofKind(run(s, 6 * STEP), 'break').length);
    }
    const wholeWalls = s.walls.filter((wall) => wall.hp === WHOLE).length;
    return { s, wallsInGates, inTheOpen, brokenAtDawn, wholeWalls };
  }

  test('wear in the open, and not round a base of their own side', () => {
    const { s, inTheOpen, wholeWalls, wallsInGates } = goThroughDawns(2);

    expect(s.walls).toContain(inTheOpen);
    expect(inTheOpen.hp).toBe(WHOLE - 2 * WEAR);
    expect(wholeWalls).toBe(wallsInGates);
  });

  test('fall on the third dawn, and everyone hears it', () => {
    const { s, inTheOpen, brokenAtDawn, wholeWalls, wallsInGates } = goThroughDawns(3);

    expect(s.walls).not.toContain(inTheOpen);
    expect(brokenAtDawn).toEqual([0, 0, 1]);
    expect(wholeWalls).toBe(wallsInGates);
  });

  test('do not wear in the campaign', () => {
    const { s, inTheOpen } = goThroughDawns(3, makeScriptedMission);

    expect(s.walls).toContain(inTheOpen);
    expect(inTheOpen.hp).toBe(WHOLE);
  });

  test('wear round a base that was taken, and those of its new owner round their own do not', () => {
    const { s, inTheOpen } = goThroughDawns(1, (war) => {
      baseOf(war, 1).o = 0;
    });

    const gateOfOwner = s.walls.filter((wall) => wall.o === 0 && wall !== inTheOpen);
    const gateOfLoser = s.walls.filter((wall) => wall.o === 1);
    expect(gateOfOwner.length).toBeGreaterThan(0);
    expect(gateOfLoser.length).toBeGreaterThan(0);
    expect(new Set(gateOfOwner.map((wall) => wall.hp))).toEqual(new Set([WHOLE]));
    expect(new Set([...gateOfLoser, inTheOpen].map((wall) => wall.hp))).toEqual(new Set([WHOLE - WEAR]));
  });

  test("do not wear round a teammate's base", () => {
    // The gate of player 1 belongs to player 0, whose own base is gone.
    const { wholeWalls, wallsInGates } = goThroughDawns(
      1,
      (s) => {
        const { x, y } = baseOf(s, 1);
        baseOf(s, 0).o = Sim.NOBODY;
        for (const wall of s.walls) if (Math.hypot(wall.x1 - x, wall.y1 - y) < 140) wall.o = 0;
      },
      [0, 0, 1, 1],
    );

    expect(wholeWalls).toBe(wallsInGates - RULES.gate.segments);
  });
});

// Only ever in the campaign. Everyone else loses broken walls for good.
describe('whoever mends', () => {
  /** An airstrike breaks one wall of theirs, another far away is nearly broken, and a new day begins. */
  function nightAfterStrike({ mends, isGuarded = false }: { mends: boolean; isGuarded?: boolean }) {
    const s = levelWar({ players: 2, seed: 7 });
    const [model] = s.troops;
    s.walls = [];
    keepOnlyBases(s);
    stopTraining(s);
    s.troops = [];
    makeScriptedMission(s);
    const [striker, owner] = s.players;
    owner.mends = mends;
    owner.inv.wall = 9;
    striker.inv.strike = 1;
    const [x, y] = middleOf(s);
    const placeWallAt = (wallX: number) =>
      Sim.placeWall(s, owner.id, { x1: wallX, y1: y - 20, x2: wallX, y2: y + 20 })!; // the ground is free
    placeWallAt(x);
    const damaged = placeWallAt(x + 300);
    damaged.hp = 9;
    Sim.apply(s, striker.id, ['put', 'strike', x, y]);
    run(s, 3);
    expect(s.walls).toEqual([damaged]);

    s.t = 44.9;
    if (isGuarded) addCopies(s, model, striker.id, [[x + 10, y]], { moving: false });
    s.ev.length = 0;
    Sim.step(s, 0.2);
    Sim.step(s, STEP);
    return { s, damaged, rubble: owner.rubble ?? [] };
  }

  test('has all walls back and whole at dawn, and everyone is told', () => {
    const { s, damaged, rubble } = nightAfterStrike({ mends: true });

    expect(s.walls).toHaveLength(2);
    expect(s.walls).toContain(damaged);
    expect(damaged.hp).toBe(80);
    expect(ofKind(s.ev, 'mend')).toHaveLength(1);
    expect(rubble).toEqual([]);
  });

  test('gets none back where a rival stands in the gap', () => {
    const { s, rubble } = nightAfterStrike({ mends: true, isGuarded: true });

    expect(s.walls).toHaveLength(1);
    expect(rubble).toHaveLength(1);
  });

  test('is the only one: nobody else gets any back', () => {
    const { s, damaged } = nightAfterStrike({ mends: false });

    expect(s.walls).toEqual([damaged]);
    expect(damaged.hp).toBe(9);
  });
});
