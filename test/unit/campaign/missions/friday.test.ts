// Fridays at four: an ordinary war of all against all, in which the characters talk.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import { fridayMission } from '../../../../src/campaign/missions/friday.ts';
import { heard, ME, setClock, STEP } from './by-hand.ts';

const begin = (seed = 1) => fridayMission.build(0, seed, 1);

describe('the war', () => {
  test('six characters are out for themselves, each by their own temper', () => {
    const s = begin();

    expect(s.players.slice(1).map((player) => player.mind)).toEqual([
      'duchess',
      'magpie',
      'mason',
      'bees',
      'post',
      'major',
    ]);
    expect(s.players.map((player) => player.team)).toEqual([0, 1, 2, 3, 4, 5, 6]);
    expect(s.players.slice(1).every((player) => player.temper)).toBe(true);
  });

  test('all the rules of an ordinary war apply', () => {
    const s = begin();

    expect(s.mission.real).toBe(true);
    expect(Sim.tale(s)).toBe(false);
  });

  test('the map is always the same, and only the dice differ', () => {
    const [one, other] = [begin(1), begin(2)];

    expect(one.structs).toEqual(other.structs);
    expect(one.rng).not.toBe(other.rng);
  });
});

describe('the goal', () => {
  test('counts who is left, and names the strongest', () => {
    const s = begin();
    s.players[1].alive = false;
    const strongest = 4;
    for (let i = 0; i < 50; i++) Sim.addTroop(s, strongest, 500, 500);

    const goal = fridayMission.goal(s);

    expect(goal).toMatchObject({
      text: 'Be the last one standing: 5 to go',
      foeText: 'Strongest rival: Bees',
    });
    expect(goal.k).toBeCloseTo(1 / 6);
    expect(goal.foe).toBeGreaterThan(1 / 6);
  });

  test('has nobody to name once all are out', () => {
    const s = begin();
    for (const player of s.players) player.alive = player.id === ME;

    expect(fridayMission.goal(s)).toMatchObject({ k: 1, foe: 0, foeText: 'Nobody else is left' });
    expect(fridayMission.marks(s)).toEqual([]);
  });
});

describe('what is said', () => {
  test('the Postmaster’s letter comes after a day, and the answer four seconds later', () => {
    const s = begin();
    setClock(s, 1);
    s.t += 1;
    fridayMission.step(s, STEP, 1);
    expect(heard(s)).toContain('Postmaster: “A letter for the Duchess. From me.”');
    expect(heard(s)).not.toContain('Duchess: “A reply! With a stamp!”');

    s.t += 4;
    fridayMission.step(s, STEP, 1);

    expect(heard(s)).toContain('Duchess: “A reply! With a stamp!”');
  });

  test('the Mason has lent them the hammer, once the endgame begins', () => {
    const s = begin();
    s.final = s.t;

    fridayMission.step(s, STEP, 1);

    expect(heard(s)).toContain('Mason: “Mind the hammer. It is on loan.”');
  });

  test('there is cake once two are out', () => {
    const s = begin();
    s.players[2].alive = false;
    s.players[3].alive = false;

    fridayMission.step(s, STEP, 1);

    expect(heard(s)).toContain('Duchess: “There is cake for whoever is out.”');
  });
});
