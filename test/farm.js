// Shares jobs among as many processes as the computer has cores. A process stays for the next job, because a new one plays slowly until it has warmed up.
//   import farm from './farm.js';
//   if (farm.hand) farm.work(job => result); else farm(import.meta.filename, jobs, (result, job) => { … as they come … }).then(results => { … in the order of the jobs … });
// The hands run the same script with the same arguments. Jobs start in the order given, so put the longest first.
import cp from 'node:child_process';
import os from 'node:os';

const farm = (file, jobs, each = () => {}) =>
  new Promise((done, fail) => {
    const all = Array(jobs.length);
    let next = 0;
    let left = jobs.length;
    if (!left) return done(all);
    for (let i = 0; i < Math.min(left, os.availableParallelism()); i++) {
      const p = cp.fork(file, process.argv.slice(2), { env: { ...process.env, FARM: '1' } });
      let mine;
      const give = () => {
        if (next < jobs.length) p.send(jobs[(mine = next++)]);
        else {
          mine = -1;
          p.disconnect();
        }
      };
      give();
      p.on('message', (r) => {
        all[mine] = r;
        each(r, jobs[mine]);
        left--;
        give();
        if (!left) done(all);
      });
      p.on('close', (code) => {
        if (mine >= 0) fail(new Error(`${JSON.stringify(jobs[mine])} ended with code ${code}`));
      });
    }
  });
farm.hand = !!process.env.FARM;
farm.work = (f) => process.on('message', (job) => process.send(f(job) ?? null));
export default farm;
