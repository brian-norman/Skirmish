// Crates and wagons: which come down, when they go away, and who gets to open them.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { Drop, State } from '../../../../src/sim.ts';
import { runSupply } from '../../../../src/sim/phases/supply.ts';
import { addTroopWith, eventsOf, openField } from './field.ts';

const { RULES, NOBODY } = Sim;

function fieldWithBases(players: number) {
  const s = openField(players);
  const corners = [
    [200, 200],
    [1200, 800],
    [1200, 200],
    [200, 800],
  ];
  for (const player of s.players) {
    Sim.addStruct(s, 'base', player.id, corners[player.id][0], corners[player.id][1]);
  }
  return s;
}
function addDrop(s: State, more: Partial<Drop> = {}): Drop {
  const drop: Drop = { id: s.next++, k: 'strike', x: 700, y: 500, at: 0, capBy: NOBODY, cap: 0, ...more };
  s.drops.push(drop);
  return drop;
}

describe('coming down', () => {
  /** Has so many come down one after the other, each taken away at once, and says what they were. */
  function kindsOf(s: State, count: number) {
    for (let i = 0; i < count; i++) {
      s.nextDrop = s.t;
      runSupply(s, 0);
      s.drops = [];
    }
    return eventsOf(s, 'drop').map((event) => event.kind);
  }

  test.each([
    { players: 3, kinds: ['reinforce', 'rush', 'strike', 'turncoat'] },
    { players: 4, kinds: ['reinforce', 'rush', 'strike', 'turncoat', 'wagon'] },
  ])('with $players players all of $kinds come round in turn', ({ players, kinds }) => {
    const s = fieldWithBases(players);

    const came = kindsOf(s, 2 * kinds.length);

    expect(came.slice(0, kinds.length).sort()).toEqual(kinds);
    expect(came.slice(kinds.length).sort()).toEqual(kinds);
  });

  test('is announced ahead, and the next one is planned', () => {
    const s = fieldWithBases(2);
    s.t = 50;
    s.nextDrop = 50;

    runSupply(s, 0);

    expect(s.drops).toMatchObject([{ at: 50 + RULES.supply.fall, capBy: NOBODY, cap: 0 }]);
    expect(s.nextDrop).toBeGreaterThan(50);
  });

  test('waits while there are enough', () => {
    const s = fieldWithBases(2);
    addDrop(s);
    s.nextDrop = 0;

    runSupply(s, 0);

    expect(s.drops).toHaveLength(1);
    expect(s.nextDrop).toBe(2);
  });

  test('happens out in the open, away from bases, woods, walls and water', () => {
    const s = fieldWithBases(2);
    s.woods = [[700, 500, 150]];
    s.river = [
      [700, -100],
      [700, 1100],
    ];
    Sim.addWall(s, 0, 500, 500, 540, 500);

    kindsOf(s, 100);

    for (const { x, y } of eventsOf(s, 'drop')) {
      expect(Sim.riverDist(s, x, y)).toBeGreaterThan(RULES.river.width / 2);
      expect(Sim.segDist(x, y, 500, 500, 540, 500)).toBeGreaterThan(40);
      for (const base of s.structs) {
        expect(Sim.segDist(x, y, base.x, base.y, base.x, base.y)).toBeGreaterThan(RULES.gate.radius);
      }
    }
  });
});

describe('opening', () => {
  test('takes a while of having the ring to oneself', () => {
    const s = openField();
    const drop = addDrop(s);
    addTroopWith(s, 0, 710, 500);

    runSupply(s, RULES.supply.open * 0.99);
    expect(drop).toMatchObject({ capBy: 0, mixed: false });
    runSupply(s, RULES.supply.open * 0.02);

    expect(s.drops).toEqual([]);
    expect(s.players[0].inv.strike).toBe(1);
  });

  test('goes faster for whoever is quick, and slower for a siege crate', () => {
    const shareInASecond = (kind: 'strike' | 'siege', quick: boolean) => {
      const s = openField();
      s.players[0].quick = quick;
      const drop = addDrop(s, { k: kind });
      addTroopWith(s, 0, 710, 500);
      runSupply(s, 1);
      return drop.cap;
    };

    expect(shareInASecond('strike', false)).toBeCloseTo(1 / RULES.supply.open);
    expect(shareInASecond('strike', true)).toBeCloseTo(RULES.supply.quick / RULES.supply.open);
    expect(shareInASecond('siege', false)).toBeCloseTo(1 / RULES.final.open);
  });

  test('does not begin before it has landed', () => {
    const s = openField();
    const drop = addDrop(s, { at: 5 });
    addTroopWith(s, 0, 710, 500);

    runSupply(s, 1);

    expect(drop).toMatchObject({ capBy: NOBODY, cap: 0 });
    expect(drop.mixed).toBeUndefined();
  });

  test('stands still while rivals share the ring', () => {
    const s = openField();
    const drop = addDrop(s, { capBy: 0, cap: 0.5 });
    addTroopWith(s, 0, 710, 500);
    addTroopWith(s, 1, 690, 500);

    runSupply(s, 1);

    expect(drop).toMatchObject({ capBy: 0, cap: 0.5, mixed: true });
  });

  test.each([
    { who: 'a rival', teams: [0, 1], cap: 1 / 7 },
    { who: 'a teammate', teams: [0, 0], cap: 0.5 + 1 / 7 },
  ])('by $who who takes over is at $cap a second later', ({ teams, cap }) => {
    const s = openField(2, teams);
    const drop = addDrop(s, { capBy: 0, cap: 0.5 });
    addTroopWith(s, 1, 690, 500);

    runSupply(s, 1);

    expect(drop.capBy).toBe(1);
    expect(drop.cap).toBeCloseTo(cap);
  });

  test('stays with whoever began while a teammate is there too', () => {
    const s = openField(2, [0, 0]);
    const drop = addDrop(s, { capBy: 1, cap: 0.5 });
    addTroopWith(s, 0, 710, 500);
    addTroopWith(s, 1, 690, 500);

    runSupply(s, 1);

    expect(drop.capBy).toBe(1);
  });

  test('is not for whoever guards it as their hoard', () => {
    const s = openField();
    const drop = addDrop(s, { own: 0 });
    addTroopWith(s, 0, 710, 500);

    runSupply(s, RULES.supply.open * 2);

    expect(drop).toMatchObject({ capBy: NOBODY, cap: 0 });
  });
});

describe('what nobody wants', () => {
  const { life } = RULES.supply;

  test.each([
    { what: 'a crate', more: {}, after: life, left: 1 },
    { what: 'a crate', more: {}, after: life + 1, left: 0 },
    { what: 'a wagon', more: { k: 'wagon' }, after: RULES.wagon.life + 1, left: 0 },
    {
      what: 'a wagon left alone lately',
      more: { k: 'wagon', left: 10 },
      after: RULES.wagon.life + 5,
      left: 1,
    },
    { what: 'a siege crate', more: { k: 'siege' }, after: life * 10, left: 1 },
    { what: 'a hoard', more: { own: 0 }, after: life * 10, left: 1 },
    { what: 'a crate being opened', more: { capBy: 0 }, after: life + 1, left: 1 },
  ] as const)('$what after $after seconds: $left left', ({ more, after, left }) => {
    const s = openField();
    addDrop(s, more);
    s.t = after;

    runSupply(s, 0);

    expect(s.drops).toHaveLength(left);
  });
});
