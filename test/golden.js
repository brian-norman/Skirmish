// Does the game still play exactly the wars that were recorded in golden.json?
//   node test/golden.js            plays every war again, and names those that went differently
//   node test/golden.js --write    records them, after a change that is meant to alter how wars go
// Wars of 2 to 8 at every level, in teams, and every mission: on its own, and at each end and the middle of its strength.
// same.js asks the same of another commit. This needs no old source files, so it also works when those have moved.
import fs from 'node:fs';
import path from 'node:path';
import { createHash } from 'node:crypto';
import farm from './farm.js';
import { replay, CHECKPOINT_SECONDS } from './replay.js';
import * as Sim from '../src/sim.ts';
import * as AI from '../src/ai.ts';
import * as Campaign from '../src/campaign.ts';

// The only place that knows where the game is and how to load it.
const loadGame = () => ({ Sim, AI, Campaign });

const GOLDEN_FILE = path.join(import.meta.dirname, 'golden.json');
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
// The weakest a mission gets after losses, its own strength, and the strongest after wins: `form` in campaign.ts.
const FORMS = [-3, 0, 1.5];
const MISSION_SEED = 7;
// Enough of a checkpoint's hash to tell when a war went another way. The hash of the whole war is kept in full.
const CHECKPOINT_DIGITS = 8;

function ordinaryWars() {
  const wars = [];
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

function teamWars() {
  const wars = [];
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

// The game always gives missions the level `normal`; what makes them harder or easier is the form.
function missionWars(Campaign) {
  const wars = [];
  const missions = Campaign.MISSIONS.map((mission) => mission.id);
  missions.forEach((mission, index) => {
    const common = { mission, seed: MISSION_SEED, level: 'normal' };
    wars.push({ ...common, name: `mission ${mission}, without gifts` });
    // As in a real story, with what the friends made in the missions before have taught.
    const done = Object.fromEntries(missions.slice(0, index).map((id) => [id, 1]));
    for (const form of FORMS) wars.push({ ...common, name: `mission ${mission}, form ${form}`, form, done });
  });
  return wars;
}

// Wars with the most players take longest, and farm.js wants those first.
const allWars = () => {
  const wars = [...ordinaryWars(), ...teamWars()].sort((a, b) => b.players - a.players);
  return [...wars, ...missionWars(loadGame().Campaign)];
};

function record(war) {
  try {
    const { checkpoints, ...result } = replay(loadGame(), war, createHash('sha256'));
    const short = checkpoints.map((hash) => hash.slice(0, CHECKPOINT_DIGITS));
    return { ...result, checkpoints: short.join(' ') };
  } catch (error) {
    return { error: error.message };
  }
}

const clock = (seconds) => `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`;

// When two recordings of one war part, to the nearest checkpoint.
function whenTheyPart(expected, actual) {
  const before = expected.checkpoints.split(' ');
  const after = actual.checkpoints.split(' ');
  const same = before.findIndex((hash, index) => hash !== after[index]);
  const agreed = same < 0 ? before.length : same;
  return `after ${clock(agreed * CHECKPOINT_SECONDS)}`;
}

// What is wrong with a war, or null if it went as recorded.
function complaint(expected, actual) {
  if (actual.error) return `broke: ${actual.error}`;
  if (!expected) return 'is not in golden.json';
  if (expected.hash === actual.hash && expected.steps === actual.steps) return null;
  const sizes = ({ steps, events }) => `${steps} steps and ${events} events`;
  return `went differently ${whenTheyPart(expected, actual)}: ${sizes(actual)}, recorded ${sizes(expected)}`;
}

function fail(text) {
  console.log('FAIL', `golden: ${text}`);
  process.exitCode = 1;
}

function check(wars, results) {
  const golden = JSON.parse(fs.readFileSync(GOLDEN_FILE, 'utf8'));
  wars.forEach(({ name }, index) => {
    const wrong = complaint(golden[name], results[index]);
    if (wrong) fail(`${name}: ${wrong}`);
    else console.log('ok  ', `golden: ${name}: ${results[index].steps} steps`);
  });
  const played = new Set(wars.map((war) => war.name));
  for (const name of Object.keys(golden)) {
    if (!played.has(name)) fail(`${name}: is in golden.json but is no longer played`);
  }
}

function write(wars, results) {
  const broken = wars.filter((_, index) => results[index].error);
  if (broken.length) {
    broken.forEach((war) => fail(`${war.name}: ${results[wars.indexOf(war)].error}`));
    return;
  }
  const golden = Object.fromEntries(wars.map((war, index) => [war.name, results[index]]));
  fs.writeFileSync(GOLDEN_FILE, JSON.stringify(golden, null, 2) + '\n');
  console.log(`recorded ${wars.length} wars in ${GOLDEN_FILE}`);
}

async function main() {
  const wars = allWars();
  const results = await farm(import.meta.filename, wars);
  if (process.argv.includes('--write')) write(wars, results);
  else check(wars, results);
}

export { allWars, GOLDEN_FILE };

if (farm.hand) farm.work(record);
else if (import.meta.main) {
  main().catch((error) => {
    console.error(error.message);
    process.exitCode = 1;
  });
}
