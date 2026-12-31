// Do these rules still play exactly the same wars as another commit? For changes to sim.ts or ai.ts that should only make them faster.
//   node tools/lab/same.js [commit, origin/main if left out] [wars of each kind, 2]
// Compares every event, the fingerprint of every second and the whole state every ten, in wars of 2 to 8, in teams, and in every mission.
import { createHash } from 'node:crypto';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import { farm, isHand, work } from './farm.ts';
import { replay } from './replay.ts';
import { NOW, load, put, sourcesOf } from './versions.js';

const MODULES = ['sim', 'ai', 'campaign'];
if (isHand) {
  work(({ dir, ...o }) => {
    try {
      return play(dir, o);
    } catch (e) {
      return `broke: ${e.message}`;
    }
  });
} else compare();
function play(dir, { n, id, ...war }) {
  const [Sim, AI, Campaign] = MODULES.map((name) => load(dir, name));
  const { steps, hash } = replay(
    { Sim, AI, Campaign },
    { ...war, players: n, mission: id },
    createHash('sha256'),
  );
  return `${steps} ${hash}`;
}
function compare() {
  const ref = process.argv[2] || 'origin/main';
  const N = +process.argv[3] || 2;
  const there = fs.mkdtempSync(path.join(os.tmpdir(), 'same-'));
  const levels = ['normal', 'hard', 'easy'];
  const jobs = [];
  put(sourcesOf(ref, MODULES), there);
  for (let g = 0; g < N; g++) {
    for (const n of [8, 6, 4, 3, 2]) jobs.push({ n, seed: 900 + 77 * g + n, level: levels[(g + n) % 3] });
    jobs.push(
      { n: 6, seed: 40 + g, level: 'normal', teams: [0, 0, 1, 1, 2, 2] },
      { n: 4, seed: 60 + g, level: 'hard', teams: [0, 1, 0, 1] },
    );
  }
  for (const m of load(NOW, 'campaign').MISSIONS) {
    if (load(there, 'campaign').find(m.id)) jobs.push({ id: m.id, seed: 7, level: 'normal' });
  } // one that is new has nothing to be compared with
  const got = {};
  const both = jobs.flatMap((o, i) => [
    { ...o, i, dir: there },
    { ...o, i, dir: NOW },
  ]);
  const onResult = (r, { i }) => {
    if (!got[i]) return void (got[i] = r);
    const o = jobs[i];
    const ok = got[i] === r && !r.startsWith('broke');
    console.log(
      ok ? 'ok  ' : 'FAIL',
      `same: ${o.id || `${o.n} players${o.teams ? ' in teams' : ''}, seed ${o.seed}`}, ${o.level}: ${r.startsWith('broke') ? r : r.split(' ')[0] + ' steps'}`,
    );
    if (!ok) process.exitCode = 1;
  };
  farm(import.meta.filename, both, { onResult })
    .catch((e) => {
      console.error(e.message);
      process.exitCode = 1;
    })
    .then(() => fs.rmSync(there, { recursive: true }));
}
