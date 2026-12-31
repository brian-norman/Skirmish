// Do these rules still play exactly the same wars as another commit? For changes to sim.ts or ai.ts that should only make them faster.
//   node tools/lab/same.ts [commit, origin/main if left out] [wars of each kind, 2]
// Compares every event, the fingerprint of every second and the whole state every ten, in wars of 2 to 8, in teams, and in every mission.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { farm, isHand, work } from './farm.ts';
import { replay, type War } from './replay.ts';
import { load, NOW, put, sourcesOf } from './versions.ts';

const LEVELS = ['normal', 'hard', 'easy'];
/** Those with the most players take longest, and farm.ts wants those first. */
const PLAYER_COUNTS = [8, 6, 4, 3, 2];

/** A war to play with one of the two versions. */
interface Job {
  war: War;
  /** Which war it is, in the list of all. */
  index: number;
  /** The folder with the version. */
  folder: string;
}

/** What an error says. */
const messageOf = (error: unknown) => (error instanceof Error ? error.message : String(error));
/** Did this war end in an error? */
const isBroken = (result: string) => result.startsWith('broke');

/** Plays a war. How many steps it took and the hash of all that happened, or how it broke. */
function play({ war, folder }: Job) {
  try {
    const game = { Sim: load(folder, 'sim'), AI: load(folder, 'ai'), Campaign: load(folder, 'campaign') };
    const { steps, hash } = replay(game, war, createHash('sha256'));
    return `${steps} ${hash}`;
  } catch (error) {
    return `broke: ${messageOf(error)}`;
  }
}

/** Every war to compare. `then`: the folder with the other version. */
function warsToCompare(warsOfEach: number, then: string) {
  const wars: War[] = [];
  for (let i = 0; i < warsOfEach; i++) {
    for (const players of PLAYER_COUNTS) {
      wars.push({ players, seed: 900 + 77 * i + players, level: LEVELS[(i + players) % LEVELS.length] });
    }
    wars.push(
      { players: 6, seed: 40 + i, level: 'normal', teams: [0, 0, 1, 1, 2, 2] },
      { players: 4, seed: 60 + i, level: 'hard', teams: [0, 1, 0, 1] },
    );
  }
  // A mission that is new has nothing to be compared with.
  for (const { id } of load(NOW, 'campaign').MISSIONS) {
    if (load(then, 'campaign').find(id)) wars.push({ mission: id, seed: 7, level: 'normal' });
  }
  return wars;
}

/** What to call a war. */
const nameOf = (war: War) =>
  war.mission ?? `${war.players} players${war.teams ? ' in teams' : ''}, seed ${war.seed}`;

/** Plays the same wars with both versions, and prints those that differ. */
async function compare(ref: string, warsOfEach: number) {
  const then = fs.mkdtempSync(path.join(os.tmpdir(), 'same-'));
  put(sourcesOf(ref), then);
  const wars = warsToCompare(warsOfEach, then);
  const jobs = wars.flatMap((war, index): Job[] => [
    { war, index, folder: then },
    { war, index, folder: NOW },
  ]);

  /** What the first of the two versions to finish made of each war. */
  const firstResults = new Map<number, string>();
  const onResult = (result: string, { war, index }: Job) => {
    const other = firstResults.get(index);
    if (other === undefined) {
      firstResults.set(index, result);
      return;
    }
    const isSame = other === result && !isBroken(result);
    const outcome = isBroken(result) ? result : `${result.split(' ')[0]} steps`;
    console.log(isSame ? 'ok  ' : 'FAIL', `same: ${nameOf(war)}, ${war.level}: ${outcome}`);
    if (!isSame) process.exitCode = 1;
  };
  try {
    await farm(import.meta.filename, jobs, { onResult });
  } catch (error) {
    console.error(messageOf(error));
    process.exitCode = 1;
  }
  fs.rmSync(then, { recursive: true });
}

if (isHand) work(play);
else await compare(process.argv[2] || 'origin/main', +process.argv[3] || 2);
