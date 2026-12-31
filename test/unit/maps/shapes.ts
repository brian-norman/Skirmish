// Is the ground sound on every map of some shapes: a way between everyone, room at every gate, and nobody in the water?
// The shapes are shared out over several test files, about as much work each, because Vitest runs files side by side. N=20 tries more maps of each kind.
import { beforeAll, describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { ClimateName, CreateOptions, Shape, ShapeName, State, Struct } from '../../../src/sim.ts';
import { distance } from '../../support/staged-war.ts';

const { SHAPES, CLIMATES, RULES } = Sim;
const MAPS_OF_EACH_KIND = Number(process.env.N) || 6;
/** No two buildings may be nearer to each other. */
const ROOM_BETWEEN_BUILDINGS = 100;
/** How far the shore must be from the gate round a base. */
const ROOM_AT_GATE = 24;

// `as`: these are the keys of both.
const SHAPE_NAMES = Object.keys(SHAPES) as ShapeName[];
const KINDS = [...(Object.keys(CLIMATES) as ClimateName[]), 'mixed'] as const;

interface Country {
  s: State;
  /** What brings it back, for whoever looks into a failure. */
  options: CreateOptions;
}

/** Maps of a shape with every climate and every number of players. */
function drawCountries(shape: ShapeName): Country[] {
  const countries: Country[] = [];
  for (const climate of KINDS) {
    for (let players = 2; players <= 8; players++) {
      for (let i = 0; i < MAPS_OF_EACH_KIND; i++) {
        const options = { players, seed: i * 977 + players * 31 + 5, shape, climate };
        countries.push({ s: Sim.create(options), options });
      }
    }
  }
  return countries;
}

const basesOf = (s: State) => s.structs.filter((struct) => struct.k === 'base');
const wayBetween = (s: State, from: Struct, to: Struct) => Sim.quickest(s, from.x, from.y, to.x, to.y).cost;

/** How many times as long as for the luckiest player the way to the nearest rival is for the unluckiest. */
function unfairness(s: State) {
  const bases = basesOf(s);
  const waysToNearest = bases.map((base) =>
    Math.min(...bases.filter((other) => other !== base).map((other) => wayBetween(s, base, other))),
  );
  return Math.max(...waysToNearest) / Math.min(...waysToNearest);
}

/** Tests the ground of some shapes, chosen by their entry in SHAPES and their name. */
export function testShapes(isChosen: (shape: Shape, name: ShapeName) => boolean) {
  describe.each(SHAPE_NAMES.filter((name) => isChosen(SHAPES[name], name)))(
    'the maps of the shape %s',
    (shape) => {
      let countries: Country[];

      beforeAll(() => {
        countries = drawCountries(shape);
      });

      const expectNone = (isWrong: (s: State, options: CreateOptions) => boolean) => {
        const wrong = countries.filter(({ s, options }) => isWrong(s, options));
        expect(wrong.map(({ options }) => options)).toEqual([]);
      };

      // `create` gives up on a map that cuts somebody off, and makes a plain one. Headlands take three players.
      test('have that shape', () => {
        expectNone(({ place }, { players }) => {
          const isTooFew = shape === 'headlands' && players! < 3;
          return place![0] !== shape && !isTooFew;
        });
      });

      test('have a base and a post for everyone, and one more', () => {
        expectNone((s, { players }) => s.structs.length < players! * 2 + 1);
      });

      test('have room between buildings', () => {
        expectNone((s) =>
          s.structs.some((struct) =>
            s.structs.some((other) => other !== struct && distance(struct, other) < ROOM_BETWEEN_BUILDINGS),
          ),
        );
      });

      test('have a way to every building', () => {
        expectNone((s) => s.structs.some((struct) => !(wayBetween(s, basesOf(s)[0], struct) < 1e9)));
      });

      test('have room for every gate on the shore', () => {
        expectNone((s) => {
          const hasShore = s.coast.length > 0 || s.lakes.length > 0;
          return (
            hasShore &&
            basesOf(s).some(({ x, y }) => Sim.shoreDist(s, x, y) < RULES.gate.radius + ROOM_AT_GATE)
          );
        });
      });

      test('have nobody in the water', () => {
        expectNone((s) => s.troops.some((troop) => Sim.deep(s, troop.x, troop.y)));
      });

      test('have a way to the nearest rival that is about as long for everyone', () => {
        expectNone((s) => !(unfairness(s) < 2.2));
      });
    },
  );
}
