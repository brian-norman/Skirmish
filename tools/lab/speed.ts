// How long does a step of the simulation take? node tools/lab/speed.ts [commit to compare with, e.g. origin/main]
// The same wars for everyone, with the computers of today. With a commit: its simulation against this one. Times are the best of three rounds, as other programs only ever make it slower.
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { State } from '../../src/sim/types.ts';
import { playWhile, STEP_SECONDS } from './playing.ts';
import { load, mainFile, NOW, passOn, put, sourcesOf } from './versions.ts';

/** The most crowded moments of a few wars: how many players, and the day. */
const CROWDED_MOMENTS = [
  [2, 3],
  [4, 5],
  [8, 5],
];
/** How many wars of each kind. */
const WARS = [0, 1];
const ROUNDS = 3;
const STEPS_PER_WAR = 1500;
/** The first argument of the processes that take the time, followed by the folder with a version and the one with the wars. */
const TAKE_TIME = 'time';

/** What a step takes, in microseconds, and the most troops at the start. */
type Times = [rules: number, computers: number, troops: number];
/** The times by number of players. */
type AllTimes = Record<string, Times>;

/** Where a war is kept between the processes. */
const warFile = (folder: string, players: number | string, war: number) =>
  path.join(folder, `${players}-${war}.json`);

/** Steps wars over and over from the same start. Returns the best times. */
function takeTimes(gameFolder: string, warFolder: string): AllTimes {
  const Sim = load(gameFolder, 'sim');
  const AI = load(gameFolder, 'ai');

  /** The time that both took in all these wars, in nanoseconds, and how many steps that was. */
  const playRound = (starts: State[]) => {
    let rules = 0n;
    let computers = 0n;
    let steps = 0;
    for (const start of starts) {
      const s = Sim.fit(JSON.parse(JSON.stringify(start)) as State);
      for (let i = 0; i < STEPS_PER_WAR && s.over === null; i++) {
        const before = process.hrtime.bigint();
        Sim.step(s, STEP_SECONDS);
        const between = process.hrtime.bigint();
        AI.step(s, STEP_SECONDS, 'hard');
        computers += process.hrtime.bigint() - between;
        rules += between - before;
        steps++;
        s.ev.length = 0;
      }
    }
    return { rules: Number(rules) / steps / 1e3, computers: Number(computers) / steps / 1e3 };
  };

  return Object.fromEntries(
    CROWDED_MOMENTS.map(([players]) => {
      const starts: State[] = WARS.map((war) =>
        JSON.parse(fs.readFileSync(warFile(warFolder, players, war), 'utf8')),
      );
      const rounds = Array.from({ length: ROUNDS }, () => playRound(starts));
      const times: Times = [
        Math.min(...rounds.map(({ rules }) => rules)),
        Math.min(...rounds.map(({ computers }) => computers)),
        Math.max(...starts.map(({ troops }) => troops.length)),
      ];
      return [players, times];
    }),
  );
}

/** Plays wars up to their crowded moments, and keeps them in a folder. */
function prepareWars(folder: string) {
  const game = { Sim: load(NOW, 'sim'), AI: load(NOW, 'ai') };
  for (const [players, days] of CROWDED_MOMENTS) {
    for (const war of WARS) {
      const s = game.Sim.create({ players, seed: 500 + war * 31, human: false });
      playWhile(s, () => s.day < days, { game });
      fs.writeFileSync(warFile(folder, players, war), JSON.stringify(s));
    }
  }
}

/** A folder with the rules of a commit and the computers of today. */
function withRulesOf(ref: string, folder: string) {
  const mixed = path.join(folder, 'mixed');
  const old = path.join(folder, 'old');
  put(sourcesOf(ref), old);
  put(sourcesOf(null), mixed);
  passOn(mainFile(old, 'sim'), mainFile(mixed, 'sim'));
  return mixed;
}

/** Times both versions, and prints the table. */
function main(ref: string | undefined) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'speed-'));
  prepareWars(folder);
  // In a process of its own, which no other version has warmed up.
  const timesOf = (gameFolder: string): AllTimes =>
    JSON.parse(
      cp.execFileSync(process.execPath, [import.meta.filename, TAKE_TIME, gameFolder, folder], {
        encoding: 'utf8',
      }),
    );
  const now = timesOf(NOW);
  const before = ref ? timesOf(withRulesOf(ref, folder)) : null;

  console.log(
    `microseconds a step (one is due every 33,333 at normal speed)${ref ? `, and ${ref} from the same start` : ''}`,
  );
  for (const [players, [rules, computers, troops]] of Object.entries(now)) {
    const comparison = before
      ? `   rules before: ${before[players][0].toFixed(0)}, so ${(before[players][0] / rules).toFixed(2)}× as fast`
      : '';
    console.log(
      `  ${players} players, from ${troops} troops: ${rules.toFixed(0)} for the rules, ${computers.toFixed(0)} for the computers${comparison}`,
    );
  }
  fs.rmSync(folder, { recursive: true });
}

const [, , first, gameFolder, warFolder] = process.argv;
if (first === TAKE_TIME) process.stdout.write(JSON.stringify(takeTimes(gameFolder, warFolder)));
else main(first);
