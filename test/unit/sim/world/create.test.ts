// What is true of every new war, whatever its country. Whether the ground is sound is in ../../maps/shapes.ts.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../../src/sim.ts';
import type { ClimateName, ShapeName, State } from '../../../../src/sim.ts';

const { RULES, NOBODY } = Sim;
const PLAYERS = [2, 3, 4, 5, 6, 7, 8];
const SHAPES = Object.keys(Sim.SHAPES) as ShapeName[];
const CLIMATES = Object.keys(Sim.CLIMATES) as ClimateName[];

const basesOf = (s: State) => s.structs.filter((building) => building.k === 'base');
const baseOf = (s: State, player: number) => basesOf(s).find((base) => base.o === player)!;
const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  Math.hypot(a.x - b.x, a.y - b.y);

describe.each(SHAPES)('%s', (shape) => {
  const wars = PLAYERS.flatMap((players) =>
    [1, 2, 3].map((seed) => Sim.create({ players, seed: seed * 101 + players, shape })),
  );

  test('every player has a base on land, in the order of the players', () => {
    for (const s of wars) {
      expect(basesOf(s).map((base) => base.o)).toEqual(s.players.map((player) => player.id));
      expect(basesOf(s).every((base) => !Sim.deep(s, base.x, base.y))).toBe(true);
    }
  });

  test('every player starts with the same kit, troops and gate', () => {
    for (const s of wars) {
      for (const player of s.players) {
        expect(player.inv).toEqual(RULES.startKit);
        const troops = s.troops.filter((troop) => troop.o === player.id);
        expect(troops).toHaveLength(RULES.startTroops);
        const base = baseOf(s, player.id);
        expect(troops.every((troop) => Math.abs(distance(troop, base) - 58) < 1e-6)).toBe(true);
        expect(s.walls.filter((wall) => wall.o === player.id)).toHaveLength(RULES.gate.segments);
      }
    }
  });

  test('nobody owns anything else, and no two things have the same id', () => {
    for (const s of wars) {
      const others = s.structs.filter((building) => building.k !== 'base');
      expect(others.every((building) => building.o === NOBODY)).toBe(true);
      const ids = [...s.structs, ...s.walls, ...s.troops].map(({ id }) => id);
      expect(new Set(ids).size).toBe(ids.length);
      expect(Math.max(...ids)).toBeLessThan(s.next);
    }
  });

  test('no forest covers a building or a gate', () => {
    for (const s of wars) {
      for (const base of basesOf(s)) {
        for (const [x, y, radius] of s.woods) {
          expect(distance(base, { x, y })).toBeGreaterThan(radius + RULES.gate.radius);
        }
      }
    }
  });
});

describe('what was asked for', () => {
  test.each(CLIMATES)('a country of the climate %s', (climate) => {
    const s = Sim.create({ players: 4, seed: 2, shape: 'plains', climate });

    expect(s.place).toEqual(['plains', climate]);
  });

  test('a duel in the headlands has two bays, which is the narrows', () => {
    expect(Sim.create({ players: 2, seed: 2, shape: 'headlands' }).place![0]).toBe('narrows');
  });

  test('asking for the country that chance would choose gives the same war', () => {
    for (let seed = 1; seed <= 30; seed++) {
      const drawn = Sim.create({ players: 5, seed });
      const [shape, climate] = drawn.place!;

      expect(Sim.create({ players: 5, seed, shape, climate })).toEqual(drawn);
    }
  });

  test('without neutrals there are only bases', () => {
    RULES.neutrals = false;
    try {
      expect(Sim.create({ players: 4, seed: 1 }).structs).toHaveLength(4);
    } finally {
      RULES.neutrals = true;
    }
  });

  test.each([
    { shape: 'moat', group: RULES.river, rule: 'on' },
    { shape: 'mere', group: RULES.water, rule: 'lakes' },
    { shape: 'island', group: RULES.water, rule: 'coast' },
    { shape: 'isles', group: RULES.water, rule: 'coast' },
  ] as const)('$shape becomes plains without the $rule rule it needs', ({ shape, group, rule }) => {
    const switches = group as Record<string, unknown>;
    switches[rule] = false;
    try {
      expect(Sim.create({ players: 4, seed: 1, shape }).place![0]).toBe('plains');
    } finally {
      switches[rule] = true;
    }
  });
});

describe('teams', () => {
  test.each([
    { teams: [0, 1, 0, 1] },
    { teams: [1, 1, 0, 0] },
    { teams: [0, 1, 0, 1, 0, 1] },
    { teams: [0, 1, 2, 0, 1, 2] },
  ])('teammates sit next to each other: $teams', ({ teams }) => {
    for (let seed = 1; seed <= 10; seed++) {
      const s = Sim.create({ players: teams.length, seed, teams, shape: 'plains' });
      const angle = (player: number) => {
        const { x, y } = baseOf(s, player);
        return Math.atan2((y - s.h / 2) / (s.h / 2 - 205), (x - s.w / 2) / (s.w / 2 - 205));
      };
      const roundTheRing = s.players.map(({ id }) => id).toSorted((a, b) => angle(a) - angle(b));

      const seats = roundTheRing.map((id) => teams[id]);
      const borders = seats.filter((team, i) => team !== seats[(i + 1) % seats.length]).length;

      expect(s.teams).toBe(true);
      expect(borders).toBe(new Set(teams).size);
    }
  });
});

describe('fair seats', () => {
  test.each(PLAYERS)(
    'with %i players on open plains, nobody is hemmed in much more than another',
    (players) => {
      for (let seed = 1; seed <= 20; seed++) {
        const s = Sim.create({ players, seed, shape: 'plains' });
        const bases = basesOf(s);

        const nearestRivals = bases.map((base) =>
          Math.min(...bases.filter((other) => other !== base).map((other) => distance(base, other))),
        );

        expect(Math.max(...nearestRivals) / Math.min(...nearestRivals)).toBeLessThan(1.6);
      }
    },
  );

  test('the map is wider with more players', () => {
    const widths = PLAYERS.map((players) => Sim.create({ players, seed: 1, shape: 'plains' }).w);

    expect(widths).toEqual(widths.toSorted((a, b) => a - b));
    expect(new Set(widths).size).toBe(widths.length);
  });
});

describe('the name of a country', () => {
  test.each([
    { place: ['bay', 'forest'], name: 'The great bay: deep forest' },
    { place: ['isles', 'mixed'], name: 'The archipelago: a land of many kinds' },
    { place: null, name: '' },
  ] as const)('$name', ({ place, name }) => {
    const s = Sim.blank({ players: 2, w: 1000, h: 800 });
    s.place = place && [...place];

    expect(Sim.country(s)).toBe(name);
  });
});
