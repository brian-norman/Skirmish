// Two versions of the computer in one war, seat by seat. comparing.ts starts this file by itself, with a `Share` in JSON, and reads what it prints.
import type * as AIModule from '../../../src/ai.ts';
import type { Player, State } from '../../../src/sim/types.ts';
import { setDeep } from '../options.ts';
import { STEP_SECONDS } from '../playing.ts';
import { load, NOW } from '../versions.ts';

const LAST_DAY = 25;

/** Who sits at the table. */
export interface Table {
  players: number;
  level: string;
  /** The folder with the other version (versions.ts). */
  oldFolder: string;
  /** Changes to LEVELS, such as `hard.wing=0`, for the new side and for the old. */
  newSettings: string[];
  oldSettings?: string[];
}
/** The maps that one process plays: every `by`th from `from` on, up to `to`. */
export interface Share extends Table {
  from: number;
  by: number;
  to: number;
}
/** What came of the two wars on one map. */
export interface MapResult {
  /** How many of them the new side won, less what an even table would give. */
  gain: number;
  minutes: number[];
}

type Computer = typeof AIModule;

/** Changes the numbers of a version of the computer. */
function change({ LEVELS }: Computer, settings: string[]) {
  for (const setting of settings) {
    const [name, value] = setting.split('=');
    if (!setDeep(LEVELS, name, JSON.parse(value))) throw new Error(`no such setting: ${name}`);
  }
}

/** The seats of the new side. With an odd number of players it has one seat, or when `swapped` all but one. */
function newSeats(s: State, map: number, swapped: number): boolean[] {
  const players = s.players.length;
  return s.players.map(({ id }) =>
    players % 2 ? (id === map % players) !== Boolean(swapped) : id % 2 === swapped,
  );
}

/** Plays one war. The computers take their turns one seat after the other, as in a real war. */
function playWar(s: State, computerOf: (player: Player) => Computer, level: string) {
  const Sim = load(NOW, 'sim');
  while (s.over === null && s.day < LAST_DAY) {
    Sim.step(s, STEP_SECONDS);
    for (const player of s.players) {
      if (!player.alive) continue;
      for (const other of s.players) other.ai = other === player;
      computerOf(player).step(s, STEP_SECONDS, level);
    }
    for (const player of s.players) player.ai = true;
    s.ev.length = 0;
  }
}

/** Plays every map of this share twice, with the seats swapped. */
function playShare({ players, level, oldFolder, newSettings, oldSettings = [], from, by, to }: Share) {
  const Sim = load(NOW, 'sim');
  const newComputer = load(NOW, 'ai');
  const oldComputer = load(oldFolder, 'ai');
  change(newComputer, newSettings);
  change(oldComputer, oldSettings);

  const results: MapResult[] = [];
  for (let map = from; map < to; map += by) {
    let gain = 0;
    const minutes: number[] = [];
    for (const swapped of [0, 1]) {
      const s = Sim.create({ players, seed: 9000 + map * 37, human: false });
      const isNew = newSeats(s, map, swapped);
      s.clocks = s.players.map((_, i) => i / players);
      playWar(s, ({ id }) => (isNew[id] ? newComputer : oldComputer), level);
      if (s.over !== null) gain += Number(isNew[s.over]) - isNew.filter(Boolean).length / players;
      minutes.push(s.t / 60);
    }
    results.push({ gain, minutes });
  }
  return results;
}

if (import.meta.main) process.stdout.write(JSON.stringify(playShare(JSON.parse(process.argv[2]))));
