// Has wars played, on every core, and keeps them, so that asking again is free and asking for more only plays the new ones.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { Worker } from 'node:worker_threads';
import type { TableRecord, WarRecord } from '../metrics.ts';
import type { TableJob, WarJob } from './play-war.ts';
import type { RuleSet } from './rule-sets.ts';
import type { SuiteName } from './suites.ts';
import type { Table } from './tables.ts';

const WORKER = path.join(import.meta.dirname, 'war-worker.ts');

/** Wars that belong together: they have the same rules, and end up in one report. */
interface AnySet {
  rules: RuleSet;
  players: number;
  level: string;
  suite?: SuiteName | undefined;
}
/** Ordinary wars, or those of a suite: the first so many. */
export interface WarSet extends AnySet {
  wars: number;
}
/** Wars between plans. */
export interface TableSet extends AnySet {
  tables: Table[];
}

type AnyRecord = WarRecord | TableRecord;
/** What a war is known by among those of its set. */
type Id = string | number;
/** What tells a war from the others of its set. */
const idOf = (war: AnyRecord | WarJob | TableJob): Id => ('key' in war ? war.key : war.index);

/** A file with the wars of one set that were played before. */
interface Shelf {
  file: string;
  records: Map<Id, AnyRecord>;
}
/** A war that is still to be played, and where it will be kept. */
interface Task {
  job: WarJob | TableJob;
  shelf: Shelf;
}

/** Finds the file where the wars of a set are kept, and what is in it already. */
function openShelf({ rules, players, level, suite = undefined }: AnySet): Shelf {
  const file = path.join(rules.folder, `${players}-${level}-${suite || 'plain'}.jsonl`);
  const records = new Map<Id, AnyRecord>();
  if (!fs.existsSync(file)) return { file, records };
  for (const line of fs.readFileSync(file, 'utf8').split('\n')) {
    try {
      const record: AnyRecord = JSON.parse(line);
      records.set(idOf(record), record);
    } catch {} // the last line may be half written
  }
  return { file, records };
}

/** Plays wars on every core, and puts them on their shelves. */
function playAll(tasks: Task[], onPlayed: (count: number) => void) {
  const waiting = [...tasks];
  let played = 0;
  return new Promise<void>((resolve, reject) => {
    const hire = () => {
      const worker = new Worker(WORKER);
      let task: Task | undefined;
      const give = () => {
        task = waiting.shift();
        if (task) worker.postMessage(task.job);
        else void worker.terminate();
      };
      worker.on('message', (record: AnyRecord) => {
        const { file, records } = task!.shelf; // it only answers when it was given one
        records.set(idOf(record), record);
        fs.appendFileSync(file, `\n${JSON.stringify(record)}`);
        played++;
        onPlayed(played);
        if (played === tasks.length) resolve();
        give();
      });
      worker.on('error', reject);
      give();
    };
    for (let i = 0; i < Math.min(tasks.length, os.availableParallelism()); i++) hire();
  });
}

/** The records of some lists of jobs, each from its own set, in the order of the jobs. Plays those that are not there yet. */
async function recordsOf(lists: { set: AnySet; jobs: (WarJob | TableJob)[] }[], isQuiet: boolean) {
  const shelves = lists.map(({ set }) => openShelf(set));
  const tasks = lists.flatMap(({ jobs }, i) =>
    jobs.filter((job) => !shelves[i].records.has(idOf(job))).map((job): Task => ({ job, shelf: shelves[i] })),
  );
  // The longest first, so that no core sits idle at the end.
  tasks.sort((a, b) => b.job.players - a.job.players || a.job.index - b.job.index);

  if (tasks.length) {
    const began = Date.now();
    await playAll(tasks, (count) => {
      if (!isQuiet && process.stderr.isTTY) process.stderr.write(`\r${count}/${tasks.length} wars `);
    });
    const seconds = ((Date.now() - began) / 1000).toFixed(0);
    if (!isQuiet) console.error(`\rplayed ${tasks.length} wars in ${seconds} s`);
  }
  return lists.map(({ jobs }, i) => jobs.map((job) => shelves[i].records.get(idOf(job))));
}

interface Telling {
  /** Do not say how far it is. */
  isQuiet?: boolean;
}

/** The wars of each set, in the order of their maps. */
export async function warsOf(sets: WarSet[], { isQuiet = false }: Telling = {}) {
  const lists = sets.map((set) => {
    const { rules, players, level, suite } = set;
    const jobs = Array.from({ length: set.wars }, (_, index) => ({ rules, players, level, suite, index }));
    return { set, jobs };
  });
  return (await recordsOf(lists, isQuiet)) as WarRecord[][]; // as these jobs have no key
}

/** The wars at the tables of each set, in the order of the tables. */
export async function warsAtTables(sets: TableSet[]) {
  const lists = sets.map((set) => {
    const { rules, players, level } = set;
    const jobs = set.tables.map(({ index, seats, key }) => ({ rules, players, level, index, seats, key }));
    return { set, jobs };
  });
  return (await recordsOf(lists, false)) as TableRecord[][]; // as these jobs have a key
}
