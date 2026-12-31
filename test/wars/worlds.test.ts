// Is every country still made exactly as recorded in worlds.json? A country is one long chain of random draws, so a single draw more or
// less changes all of it. The recorded wars in golden.json see only a few countries. This sees every shape in every climate, for every
// number of players. If a change is meant to alter countries, record them again, and commit worlds.json with it:
//   npx vitest run worlds.test -u
import { createHash } from 'node:crypto';
import { expect, test } from 'vitest';
import * as Sim from '../../src/sim.ts';
import type { ClimateName, ShapeName } from '../../src/sim.ts';

const MOST_PLAYERS = 8;
// Enough of a hash to notice any change. A whole one would only make the file longer.
const HASH_DIGITS = 16;
const SHAPES = Object.keys(Sim.SHAPES) as ShapeName[];
const CLIMATES = [...(Object.keys(Sim.CLIMATES) as ClimateName[]), 'mixed'] as const;

/** The hash of a new war, down to the last troop and random number. */
function hashOfWorld(options: Sim.CreateOptions) {
  const world = JSON.stringify(Sim.create({ ...options, human: false }));
  return createHash('sha256').update(world).digest('hex').slice(0, HASH_DIGITS);
}

/** Every shape in every climate for 2 to 8 players, each with a seed of its own. Every other one is played in two teams. */
function hashesOfAllCountries() {
  const hashes: Record<string, string> = {};
  let seed = 0;
  for (const shape of SHAPES) {
    for (const climate of CLIMATES) {
      for (let players = 2; players <= MOST_PLAYERS; players++) {
        seed++;
        const teams = seed % 2 ? Array.from({ length: players }, (_, id) => id % 2) : null;
        const name = `${shape}, ${climate}, ${players} players${teams ? ' in teams' : ''}, seed ${seed}`;
        hashes[name] = hashOfWorld({ shape, climate, players, teams, seed });
      }
    }
  }
  return hashes;
}

/** Wars that leave the country to chance, as most do. */
function hashesOfDrawnCountries() {
  const hashes: Record<string, string> = {};
  for (let seed = 1; seed <= 100; seed++) {
    const players = 2 + (seed % (MOST_PLAYERS - 1));
    hashes[`any country, ${players} players, seed ${seed}`] = hashOfWorld({ players, seed });
  }
  return hashes;
}

test('every country is made as recorded', async () => {
  const hashes = { ...hashesOfAllCountries(), ...hashesOfDrawnCountries() };

  await expect(JSON.stringify(hashes, null, 2) + '\n').toMatchFileSnapshot('./worlds.json');
});
