// What follows from how strong everyone is. A base counts as eight troops, so strengths are set by adding troops to that.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { State } from '../../../../src/sim.ts';
import { judgeFortunes } from '../../../../src/sim/phases/fortunes.ts';
import { addTroops, eventsOf, makeScriptedMission, openField } from './field.ts';

const { RULES, NOBODY } = Sim;
const DAY = RULES.daySeconds;

/** Everyone has a base, and as many troops as makes them this strong. The crown can be given already. */
function fieldOf(strengths: number[], teams?: number[]): State {
  const s = openField(strengths.length, teams);
  s.t = RULES.crown.from;
  for (const player of s.players) Sim.addStruct(s, 'base', player.id, 200 + 200 * player.id, 500);
  setStrengths(s, strengths);
  return s;
}
function setStrengths(s: State, strengths: number[]) {
  s.troops = [];
  for (const [owner, strength] of strengths.entries()) addTroops(s, owner, strength - 8, 100, 100);
}

describe('the crown', () => {
  test.each([
    { strengths: [124, 100, 50], crown: NOBODY, why: 'too small a lead' },
    { strengths: [125, 100, 50], crown: 0, why: 'enough of a lead' },
    { strengths: [50, 100, 125], crown: 2, why: 'enough of a lead' },
    { strengths: [124, 100], crown: NOBODY, why: 'too small a lead in a duel' },
    { strengths: [125, 100], crown: 0, why: 'enough of a lead in a duel' },
  ])('goes to $crown at $strengths: $why', ({ strengths, crown }) => {
    const s = fieldOf(strengths);

    judgeFortunes(s);

    expect(s.crown).toBe(crown);
  });

  test.each([
    { strengths: [111, 100, 50], crown: 0 },
    { strengths: [109, 100, 50], crown: NOBODY },
    { strengths: [100, 125, 50], crown: 1 },
  ])('of player 0 is with $crown at $strengths', ({ strengths, crown }) => {
    const s = fieldOf(strengths);
    s.crown = 0;

    judgeFortunes(s);

    expect(s.crown).toBe(crown);
    expect(eventsOf(s, 'crown')).toEqual(crown === 0 ? [] : [{ k: 'crown', o: crown, was: 0 }]);
  });

  test('is not given early in the war', () => {
    const s = fieldOf([200, 100, 50]);
    s.t = RULES.crown.from - 0.01;

    judgeFortunes(s);

    expect(s.crown).toBe(NOBODY);
  });

  test('is not worn once two sides are left of more', () => {
    const s = fieldOf([200, 100, 50]);
    s.crown = 0;
    s.players[2].alive = false;

    judgeFortunes(s);

    expect(s.crown).toBe(NOBODY);
  });

  test('is judged without teammates', () => {
    const s = fieldOf([130, 129, 100, 90], [0, 0, 1, 2]);

    judgeFortunes(s);

    expect(s.crown).toBe(0);
  });
});

describe('the spur', () => {
  test.each([
    { strengths: [100, 100], spurs: [1, 1] },
    { strengths: [110, 100], spurs: [1, 1.1] },
    { strengths: [100, 200], spurs: [RULES.behind.most, 1] },
    { strengths: [100, 200, 200], spurs: [1, 1, 1] },
  ])('at $strengths is $spurs', ({ strengths, spurs }) => {
    const s = fieldOf(strengths);

    judgeFortunes(s);

    expect(s.players.map((player) => player.spur)).toEqual(spurs);
  });
});

describe('a last stand', () => {
  test.each([
    { own: 49, isDue: true, why: 'far outnumbered' },
    { own: 50, isDue: false, why: 'not outnumbered enough' },
  ])('begins for whoever is $why: $isDue', ({ own, isDue }) => {
    const s = fieldOf([100, own, 40 + own]);

    judgeFortunes(s);

    expect(!!s.players[1].stand).toBe(isDue);
    const begun = eventsOf(s, 'stand').filter((event) => event.o === 1);
    expect(begun).toEqual(isDue ? [{ k: 'stand', o: 1, on: true, x: 400, y: 500 }] : []);
  });

  test('does not begin with a second base', () => {
    const s = fieldOf([200, 30, 150]);
    Sim.addStruct(s, 'base', 1, 900, 200);

    judgeFortunes(s);

    expect(s.players[1].stand).toBe(false);
  });

  test('is judged against rivals, not against a strong teammate', () => {
    const s = fieldOf([200, 60, 100, 100], [0, 0, 1, 1]);

    judgeFortunes(s);

    expect(s.players[1].stand).toBe(false);
  });

  test('goes on until they are back to a good share, which earns another', () => {
    const s = fieldOf([100, 40]);
    judgeFortunes(s);

    setStrengths(s, [100, 69]);
    judgeFortunes(s);
    expect(s.players[1].stand).toBe(true);
    setStrengths(s, [100, 70]);
    judgeFortunes(s);
    expect(s.players[1]).toMatchObject({ stand: false, stood: 0 });
    setStrengths(s, [100, 40]);
    judgeFortunes(s);

    expect(s.players[1].stand).toBe(true);
    expect(eventsOf(s, 'stand').map((event) => event.on)).toEqual([true, false, true]);
  });

  test('lasts its days, and does not come again while they are as weak', () => {
    const s = fieldOf([100, 40]);
    judgeFortunes(s);

    s.t += RULES.stand.days * DAY;
    judgeFortunes(s);
    expect(s.players[1].stand).toBe(false);
    s.t += 1;
    judgeFortunes(s);

    expect(s.players[1].stand).toBe(false);
  });
});

describe('the endgame', () => {
  test.each([
    { sides: 2, days: RULES.final.from },
    { sides: 3, days: RULES.final.late },
  ])('begins after $days days with $sides sides left', ({ sides, days }) => {
    const s = fieldOf(Array(sides).fill(50));

    s.t = days * DAY - 0.01;
    judgeFortunes(s);
    expect(s.final).toBeNull();
    s.t = days * DAY;
    judgeFortunes(s);

    expect(s.final).toBe(days * DAY);
    expect(s.siegeAt).toBe(days * DAY + RULES.final.first);
    expect(eventsOf(s, 'final')).toHaveLength(1);
  });

  test('does not begin by itself in a scripted mission', () => {
    const s = fieldOf([50, 50]);
    makeScriptedMission(s);
    s.t = RULES.final.late * DAY;

    judgeFortunes(s);

    expect(s.final).toBeNull();
  });

  test('ends siege power when it has run out', () => {
    const s = fieldOf([50, 50]);
    s.players[0].siege = s.t;
    s.players[1].siege = s.t + 1;

    judgeFortunes(s);

    expect(s.players.map((player) => player.siege)).toEqual([0, s.t + 1]);
    expect(eventsOf(s, 'spent')).toEqual([{ k: 'spent', o: 0 }]);
  });
});

test('nothing comes by itself where things happen by a script', () => {
  const s = fieldOf([200, 20, 20]);
  s.t = RULES.final.late * DAY;
  s.scripted = true;

  judgeFortunes(s);

  expect(s.ev).toEqual([]);
});
