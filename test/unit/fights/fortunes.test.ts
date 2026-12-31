// The crown and the last stand, and what a duel has of them.
import './other-rules.ts';
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { State } from '../../../src/sim.ts';
import {
  addCopies,
  baseOf,
  distance,
  inRows,
  levelWar,
  run,
  savedAndLoaded,
  STEP,
  stopTraining,
} from '../../support/staged-war.ts';
import { makeScriptedMission } from '../sim/phases/field.ts';

const { RULES, NOBODY } = Sim;

describe('a war of three', () => {
  function evenStart() {
    const s = levelWar({ players: 3, seed: 5 });
    const model = { ...s.troops[0] };
    stopTraining(s);
    run(s, 5);
    return { s, model };
  }

  /** The same, once player 0 has sixty troops more and there may be a crown. */
  function outnumbered() {
    const { s, model } = evenStart();
    s.t = RULES.crown.from;
    const { x, y } = baseOf(s, 0);
    addCopies(s, model, 0, inRows(60, [x - 50, y - 50], 8));
    run(s, 1.1);
    return { s, model };
  }

  /** The same, once player 1 has taken a barracks from player 0. */
  function robbed() {
    const { s, model } = outnumbered();
    const barracks = s.structs.find((struct) => struct.k === 'barracks')!; // three players have three between them
    barracks.o = 0;
    s.troops = s.troops.filter((troop) => troop.o !== 2 || distance(troop, barracks) > 300);
    addCopies(s, model, 1, inRows(5, [barracks.x - 30, barracks.y + 30], 8));
    const troopsBefore = Sim.troopCount(s, 1);
    run(s, 13);
    return { s, barracks, troopsBefore };
  }

  test('begins without a crown and without a last stand', () => {
    const { s } = evenStart();

    expect(s.crown).toBe(NOBODY);
    expect(s.players.filter((player) => player.stand)).toEqual([]);
  });

  test('crowns the strongest, and the outnumbered make a last stand', () => {
    const { s } = outnumbered();

    expect(s.crown).toBe(0);
    expect(s.players.map((player) => player.stand)).toEqual([false, true, true]);
  });

  test('brings troops to whoever takes a building from the crown', () => {
    const { s, barracks, troopsBefore } = robbed();

    expect(barracks.o).toBe(1);
    expect(Sim.troopCount(s, 1)).toBe(troopsBefore + RULES.crown.barracks);
  });

  test('sees the gate of a last stand mended whole', () => {
    const { s } = robbed();
    const gateLength = () => s.walls.filter((wall) => wall.o === 2).length;
    const whole = gateLength();
    s.walls = s.walls.filter((wall) => wall.o !== 2 || wall.id % 2 === 1);
    expect(gateLength()).toBeLessThan(whole);

    Sim.mendGate(s, 2);

    expect(gateLength()).toBe(whole);
  });

  test('ends a last stand when its days are over', () => {
    const { s } = robbed();
    expect(s.players[2].stand).toBe(true);
    s.t = 3 * RULES.daySeconds + 5;
    s.day = 3;

    run(s, RULES.stand.days * RULES.daySeconds);

    expect(s.players[2].stand).toBe(false);
  });
});

// A duel has a crown too, and whoever is behind in it trains faster, up to a limit.
describe('the crown and the help for whoever is behind', () => {
  const MOST = RULES.behind.most;

  interface Scene {
    /** How many troops more than the others player 0 has. */
    lead: number;
    players?: number;
    teams?: number[];
    change?: (s: State) => void;
  }
  /** A war at the moment from which there may be a crown, once everyone's strength has been looked at. */
  function warWith({ lead, players = 2, teams, change }: Scene) {
    const s = levelWar({ players, seed: 7, teams });
    const [model] = s.troops;
    s.t = RULES.crown.from;
    for (const struct of s.structs) struct.spawn = 0;
    const { x, y } = baseOf(s, 0);
    addCopies(s, model, 0, inRows(lead, [x - 50, y - 50], 8), { moving: false });
    change?.(s);
    run(s, 31 * STEP);
    return s;
  }
  const spursOf = (s: State) => s.players.map((player) => player.spur);

  test('an even duel has neither', () => {
    const s = warWith({ lead: 0 });

    expect(s.crown).toBe(NOBODY);
    expect(spursOf(s)).toEqual([1, 1]);
  });

  test('a little behind in a duel, one trains a little faster', () => {
    const s = warWith({ lead: 2 });

    expect(s.crown).toBe(NOBODY);
    expect(s.players[1].spur).toBeGreaterThan(1);
    expect(s.players[1].spur).toBeLessThan(MOST);
  });

  test('far behind, the other is crowned, and the help has a limit', () => {
    const s = warWith({ lead: 30 });

    expect(s.crown).toBe(0);
    expect(spursOf(s)).toEqual([1, MOST]);
  });

  test('the help is as much faster training as it says', () => {
    const s = warWith({ lead: 30 });
    const base = baseOf(s, 1);
    const before = base.spawn;

    run(s, STEP);

    const hoursPassed = STEP / Sim.HOUR;
    const usual = hoursPassed / RULES.base.spawnHours;
    expect(Math.abs((base.spawn - before) / usual - MOST)).toBeLessThan(1e-6);
  });

  test.each<Scene & { war: string }>([
    {
      war: 'once two are left of three',
      lead: 30,
      players: 3,
      change: (s) => {
        s.players[2].alive = false;
      },
    },
    { war: 'between two teams', lead: 30, players: 4, teams: [0, 0, 1, 1] },
    { war: 'in the campaign', lead: 30, change: makeScriptedMission },
  ])('there is neither $war', (scene) => {
    const s = warWith(scene);

    expect(s.crown).toBe(NOBODY);
    expect(new Set(spursOf(s))).toEqual(new Set([1]));
  });

  test('a war that was saved before there was help has nobody helped at first', () => {
    const saved: Sim.SavedState = savedAndLoaded(warWith({ lead: 30 }));
    for (const player of saved.players) delete player.spur;

    expect(spursOf(Sim.fit(saved))).toEqual([1, 1]);
  });
});
