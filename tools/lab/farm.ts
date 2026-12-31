// Shares jobs among as many processes as the computer has cores. A process stays for the next job, because a new one plays slowly
// until it has warmed up. A script that wants its jobs done this way does both sides of the work itself:
//   import { farm, isHand, work } from './farm.ts';
//   if (isHand && import.meta.main) work((job) => result);
//   else farm(import.meta.filename, jobs).then((results) => …);    in the order of the jobs
// The hands run that script, which must be one that Node can run by itself. Jobs start in the order given, so put the longest first.
import cp from 'node:child_process';
import os from 'node:os';

const MARK = 'FARM';

interface Options<Job, Result> {
  /** What the hands find in process.argv. As a rule the same as the script that asks. */
  args?: string[];
  // For whoever does not want to wait for the last one.
  onResult?: (result: Result, job: Job) => void;
}

/** Is this process one of the hands, there to work rather than to ask? */
export const isHand = Boolean(process.env[MARK]);

/** Does the jobs that are sent to this process, one after another. */
export function work<Job, Result>(play: (job: Job) => Result) {
  process.on('message', (job: Job) => process.send?.(play(job) ?? null));
}

/** Gives out the jobs, and collects their results in the same order. */
export function farm<Job, Result>(
  script: string,
  jobs: Job[],
  { args = process.argv.slice(2), onResult = () => {} }: Options<Job, Result> = {},
): Promise<Result[]> {
  const results = Array<Result>(jobs.length);
  const env = { ...process.env, [MARK]: '1' };
  let next = 0;

  // One process, until there is nothing left to give it.
  const hire = () =>
    new Promise<void>((resolve, reject) => {
      // What this process was started with is not for its hands: Vitest's processes have settings of their own.
      const hand = cp.fork(script, args, { env, execArgv: [] });
      let mine = -1;
      const give = () => {
        mine = next < jobs.length ? next++ : -1;
        if (mine < 0) hand.disconnect();
        else hand.send(jobs[mine] as cp.Serializable);
      };
      hand.on('message', (message) => {
        const result = message as Result;
        results[mine] = result;
        onResult(result, jobs[mine]);
        give();
      });
      // Not 'close', which never comes once the line to the hand has been cut.
      hand.on('exit', (code) => {
        if (mine < 0) resolve();
        else reject(new Error(`${JSON.stringify(jobs[mine])} ended with code ${code}`));
      });
      give();
    });

  const hands = Math.min(jobs.length, os.availableParallelism());
  return Promise.all(Array.from({ length: hands }, hire)).then(() => results);
}
