// Hashes every country shape in every climate (plus drawn countries) across all cores for test/wars/worlds.test.ts.
import { createHash } from 'node:crypto';
import * as Sim from '../../src/sim.ts';
import type { ClimateName, CreateOptions, ShapeName } from '../../src/sim.ts';
import { farm, isHand, work } from './farm.ts';

const MOST_PLAYERS = 8;
// Enough of a hash to notice any change. A whole one would only make the file longer.
const HASH_DIGITS = 16;
const SHAPES = Object.keys(Sim.SHAPES) as ShapeName[];
const CLIMATES = [...(Object.keys(Sim.CLIMATES) as ClimateName[]), 'mixed'] as const;

export interface WorldSpec {
  name: string;
  options: CreateOptions;
}

/** The hash of a new war, down to the last troop and random number. */
function hashOfWorld(options: CreateOptions): string {
  const world = JSON.stringify(Sim.create({ ...options, human: false }));
  return createHash('sha256').update(world).digest('hex').slice(0, HASH_DIGITS);
}

/** Every shape in every climate for 2 to 8 players, each with a seed of its own. Every other one is played in two teams. */
function allCountries(): WorldSpec[] {
  const specs: WorldSpec[] = [];
  let seed = 0;
  for (const shape of SHAPES) {
    for (const climate of CLIMATES) {
      for (let players = 2; players <= MOST_PLAYERS; players++) {
        seed++;
        const teams = seed % 2 ? Array.from({ length: players }, (_, id) => id % 2) : null;
        const name = `${shape}, ${climate}, ${players} players${teams ? ' in teams' : ''}, seed ${seed}`;
        specs.push({ name, options: { shape, climate, players, teams, seed } });
      }
    }
  }
  return specs;
}

/** Wars that leave the country to chance, as most do. */
function drawnCountries(): WorldSpec[] {
  const specs: WorldSpec[] = [];
  for (let seed = 1; seed <= 100; seed++) {
    const players = 2 + (seed % (MOST_PLAYERS - 1));
    specs.push({ name: `any country, ${players} players, seed ${seed}`, options: { players, seed } });
  }
  return specs;
}

/** Computes the map of world name to hash, in the exact order recorded in worlds.json. */
export async function hashAllCountries(): Promise<Record<string, string>> {
  const specs = [...allCountries(), ...drawnCountries()];
  const hashes = process.env.WARS_IN_PROCESS
    ? specs.map(({ options }) => hashOfWorld(options))
    : await farm<CreateOptions, string>(
        import.meta.filename,
        specs.map(({ options }) => options),
        { args: [] },
      );
  return Object.fromEntries(specs.map(({ name }, index) => [name, hashes[index]]));
}

if (import.meta.main && isHand) work(hashOfWorld);
