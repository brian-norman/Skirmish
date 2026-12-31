// The wars whose course is recorded in golden.json, and what plays them. test/wars/golden.test.ts plays them again and names those that
// went differently, and test/pages/engines.test.ts plays some of them in every browser. After a change that is meant to alter how
// wars go, record them again:  node tools/lab/golden.ts
// Wars of 2 to 8 at every level, in teams, and every mission: on its own, and at each end and the middle of its strength.
// same.ts asks the same of another commit. This needs no old source files, so it also works when those have moved.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { farm, isHand, work } from './farm.ts';
import { CHECKPOINT_SECONDS, replay, type War } from './replay.ts';
import * as AI from '../../src/ai.ts';
import * as Campaign from '../../src/campaign.ts';
import * as Sim from '../../src/sim.ts';

/** A war with the name it has in golden.json. */
export type GoldenWar = War & { name: string };

/** What golden.json keeps of a war. */
export interface Recording {
  steps: number;
  events: number;
  hash: string;
  checkpoints: string;
}
/** How a war went, unless it broke. */
export type Outcome = Recording | { error: string };

const GOLDEN_FILE = path.join(import.meta.dirname, '../../test/wars/golden.json');
const LEVELS = ['easy', 'normal', 'hard'];
const SEEDS_PER_LEVEL = 3;
const TEAM_SEEDS = 3;
const TEAMS = [
  [0, 0, 1, 1],
  [0, 1, 0, 1],
  [0, 0, 0, 1, 1],
  [0, 0, 1, 1, 2, 2],
  [0, 0, 0, 0, 1, 1, 1, 1],
];
/** The weakest a mission gets after losses, its own strength, and the strongest after wins: `form` in campaign.ts. */
const FORMS = [-3, 0, 1.5];
const MISSION_SEED = 7;
/** Enough of a checkpoint's hash to tell when a war went another way. The hash of the whole war is kept in full. */
const CHECKPOINT_DIGITS = 8;

/** Every number of players at every level. */
function ordinaryWars() {
  const wars: (GoldenWar & { players: number })[] = [];
  for (let players = 2; players <= 8; players++) {
    for (const level of LEVELS) {
      for (let round = 0; round < SEEDS_PER_LEVEL; round++) {
        const seed = 900 + 77 * round + players;
        wars.push({ name: `${players} players, ${level}, seed ${seed}`, players, seed, level });
      }
    }
  }
  return wars;
}

/** Teams of several sizes, even and uneven. */
function teamWars() {
  const wars: (GoldenWar & { players: number })[] = [];
  for (const teams of TEAMS) {
    for (let round = 0; round < TEAM_SEEDS; round++) {
      const seed = 40 + round;
      const level = LEVELS[round % LEVELS.length];
      const name = `teams ${teams.join('')}, ${level}, seed ${seed}`;
      wars.push({ name, players: teams.length, teams, seed, level });
    }
  }
  return wars;
}

/** The game always gives missions the level `normal`; what makes them harder or easier is the form. */
function missionWars() {
  const wars: GoldenWar[] = [];
  const missions: string[] = Campaign.MISSIONS.map(({ id }) => id);
  missions.forEach((mission, index) => {
    const common = { mission, seed: MISSION_SEED, level: 'normal' };
    wars.push({ ...common, name: `mission ${mission}, without gifts` });
    // As in a real story, with what the friends made in the missions before have taught.
    const done = Object.fromEntries(missions.slice(0, index).map((id) => [id, 1]));
    for (const form of FORMS) wars.push({ ...common, name: `mission ${mission}, form ${form}`, form, done });
  });
  return wars;
}

/** Wars with the most players take longest, and farm.ts wants those first. */
export function allWars(): GoldenWar[] {
  const wars = [...ordinaryWars(), ...teamWars()].sort((a, b) => b.players - a.players);
  return [...wars, ...missionWars()];
}

/** Plays a war and says how it went. */
function record(war: GoldenWar): Outcome {
  try {
    const { checkpoints, ...result } = replay({ Sim, AI, Campaign }, war, createHash('sha256'));
    const short = checkpoints.map((hash) => hash.slice(0, CHECKPOINT_DIGITS));
    return { ...result, checkpoints: short.join(' ') };
  } catch (error) {
    return { error: error instanceof Error ? error.message : String(error) };
  }
}

/** On every core, or one after another in this process, where the coverage of what they run can be seen. */
export async function playAll(wars: GoldenWar[]): Promise<Outcome[]> {
  if (process.env.WARS_IN_PROCESS) return wars.map(record);
  return farm(import.meta.filename, wars, { args: [] });
}

/** Seconds as minutes and seconds. */
const clock = (seconds: number) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

/** When two recordings of one war part, to the nearest checkpoint. */
export function whenTheyPart(expected: Recording, actual: Recording) {
  const before = expected.checkpoints.split(' ');
  const after = actual.checkpoints.split(' ');
  const same = before.findIndex((hash, index) => hash !== after[index]);
  const agreed = same < 0 ? before.length : same;
  return `after ${clock(agreed * CHECKPOINT_SECONDS)}`;
}

/** Records all of them again. */
async function write() {
  const wars = allWars();
  const outcomes = await playAll(wars);
  const broken = wars.flatMap(({ name }, index) => {
    const outcome = outcomes[index];
    return 'error' in outcome ? [`${name}: ${outcome.error}`] : [];
  });
  if (broken.length) throw new Error(`nothing was recorded, as some wars broke:\n${broken.join('\n')}`);
  const golden = Object.fromEntries(wars.map((war, index) => [war.name, outcomes[index]]));
  fs.writeFileSync(GOLDEN_FILE, JSON.stringify(golden, null, 2) + '\n');
  console.log(`recorded ${wars.length} wars in ${GOLDEN_FILE}`);
}

if (import.meta.main) {
  if (isHand) work(record);
  else await write();
}
