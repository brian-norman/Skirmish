// Which tests does this change need? Picks them by the files that differ from another commit, and runs them side by side.
//   node test/verify.js                     what the change needs
//   node test/verify.js net/teams same      that, and these as well. A part of a test comes after a slash
//   node test/verify.js --only play feel    just these
//   node test/verify.js --list              say what would run, and run nothing
//   node test/verify.js --vs HEAD~1         another commit to compare with than origin/main. Work not yet committed always counts
// Every log and screenshot goes to a folder of its own outside the repository, named at the end. VERIFY_OUT=<folder> puts them there instead.
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import cp from 'node:child_process';
import { build } from '../tools/build.js';

const root = path.join(import.meta.dirname, '..');
const CORES = os.availableParallelism();
const LIMIT = 15 * 60e3;

// cores: how much of the machine it takes; ALL runs by itself. secs: roughly how long, only so that the longest start first. args: what follows the name of the
// script, where OUT is the folder for screenshots. parts: run side by side, each by its own name. own: what is different for some of them. needs: npm packages. built: it opens the built game.
const ALL = Infinity;
const OUT = '<out>';
const page = { cores: 0.9, args: [OUT], built: true };
const own = {
  morning: { secs: 90, cores: 0.4 },
  eight: { secs: 50, cores: 1.2 },
  asleep: { secs: 65 },
  dropout: { secs: 60 },
  reload: { secs: 55 },
  attack: { secs: 10, cores: 0.3 },
  turns: { secs: 15, cores: 0.2 },
};
const read = (f) => fs.readFileSync(path.join(import.meta.dirname, f), 'utf8');
const TESTS = {
  exact: { secs: 4, cores: 1.5 },
  clock: { secs: 1 },
  pace: { secs: 1 },
  fights: { secs: 28, cores: 1.2 },
  cargo: { secs: 8, cores: 1.4 },
  maps: { secs: 12, cores: 1.2, parts: ['shore', 'isles', 'worlds', 'land', 'ways'] },
  teams: { secs: 6, cores: 3, args: ['2'] },
  lab: { secs: 3, cores: 2, args: ['check'] },
  missions: { secs: 100, cores: ALL },
  cast: { secs: 30, cores: ALL },
  same: { secs: 30, cores: ALL },
  golden: { secs: 14, cores: ALL },
  types: { secs: 1, cores: 2 },
  lint: { secs: 1, cores: 2 },
  engines: { ...page, secs: 16, cores: 2, args: [] },
  mixed: { ...page, secs: 10, cores: 1.4, args: [] },
  music: { ...page, secs: 34, cores: 2.6, args: [] },
  play: { ...page, secs: 11, cores: 2.4 },
  feel: { ...page, secs: 18, cores: 0.6 },
  walls: { ...page, secs: 14, cores: 0.6 },
  endgame: { ...page, secs: 8, cores: 2.4 },
  campaign: { ...page, secs: 28, cores: 2.4 },
  first: { ...page, secs: 16, parts: ['botsdesk', 'botsphone', 'desk', 'phone'] },
  lesson: { ...page, secs: 30, parts: ['fights', 'desk', 'phone', 'wrong'] },
  net: {
    ...page,
    secs: 45,
    cores: 0.55,
    own,
    parts: [...read('net.js').matchAll(/async (\w+)\(h\)/g)].map((m) => m[1]),
  },
  relay: {
    ...page,
    secs: 45,
    cores: 0.55,
    own,
    needs: true,
    parts: [
      'attack',
      'turns',
      'screens',
      ...read('relay.js')
        .match(/CASES = \[([^\]]*)\]/)[1]
        .match(/\w+/g),
    ],
  },
  stats: { ...page, secs: 24, cores: 1.3, args: [], needs: true },
};
const pages = Object.keys(TESTS).filter((t) => TESTS[t].args?.[0] === OUT && !TESTS[t].needs);
const WHEN = [
  // a changed file, and the tests it needs
  [
    /^src\/sim\.ts$/,
    'exact fights cargo maps teams lab golden engines missions cast first/botsdesk first/botsphone endgame walls',
  ],
  [/^src\/ai\.ts$/, 'exact cargo teams lab golden engines missions cast first/botsdesk first/botsphone'],
  [/^src\/coach\.ts$/, 'first'],
  [/^src\/tutorial\.ts$/, 'lesson'],
  [/^src\/campaign\.ts$/, 'golden engines missions campaign'],
  [/^src\/faces\.ts$/, 'campaign'],
  [
    /^(index\.html|src\/(main\.ts|debug\.ts|style\.css))$/,
    'play feel walls endgame campaign first/desk first/phone lesson/desk lesson/phone net/codes net/door net/hostBack net/reload net/rematch stats',
  ],
  [/^src\/render\.ts$/, 'play feel walls endgame campaign lesson/desk'],
  [/^src\/guide\.ts$/, 'play'],
  [/^src\/(music|songs)\.ts$/, 'music'],
  [/^src\/(net|relay-client)\.ts$/, 'pace net relay'],
  [/^worker\/(relay|war)\.ts$/, 'clock pace net relay'],
  [/^(src\/stats\.ts|worker\/(stats\.ts|queries\.sql))$/, 'stats'],
  [/^((src|worker)\/.*\.ts|vite\.config\.ts|(.*\/)?tsconfig\.json)$/, 'types'],
  [/^(index\.html|public\/.*)$/, 'mixed'],
  [/^(tools\/build\.js|vite\.config\.ts)$/, 'mixed engines play music stats'],
  [/^(wrangler\.jsonc|package(-lock)?\.json)$/, 'relay stats mixed engines types lint'],
  [/^test\/(lab|metrics|strategies)\.js$/, 'lab'],
  [/^test\/serve\.js$/, pages.join(' ')],
  [/^test\/page\.js$/, 'play feel walls endgame campaign first/desk first/phone lesson'],
  [/^test\/worker\.js$/, 'relay stats'],
  [/^test\/room\.js$/, 'net'],
  [/^test\/net\.js$/, 'relay'],
  [/^test\/farm\.js$/, 'golden missions cast same'],
  [/^test\/(replay\.js|golden\.js(on)?)$/, 'golden engines same'],
  [/^test\/versions\.js$/, 'lab same'],
  [/^test\/warp\.js$/, 'play walls endgame campaign first/desk first/phone lesson'],
];
// What no file name tells. Printed, not run: only whoever made the change knows whether it applies.
const ASK = [
  [/^src\/render\.ts$/, 'More to draw, or meant to be faster?', 'node test/frames.js origin/main'],
  [
    /^src\/(sim|ai)\.ts$/,
    'Only meant to be faster?',
    'golden must pass as it is. Also node test/verify.js --only same, then node test/speed.js origin/main',
  ],
  [
    /^src\/(sim|ai)\.ts$/,
    'Does it change how wars go?',
    'node test/golden.js --write, then node test/improve.js --vs origin/main, and decide by .claude/rules/measuring.md',
  ],
  [
    /^src\/ai\.ts$/,
    'Does the computer decide differently?',
    'node test/brains.js --level hard, and --only same with the old sim.ts: the campaign must not notice',
  ],
  [
    /^src\/sim\.ts$/,
    'Teams, or who counts as a rival? Conceding?',
    'node test/verify.js --only net/teams net/coop net/concede',
  ],
  [/^src\/sim\.ts$/, 'Maps, water or ways round?', 'node test/bias.js and node test/fair.js'],
  [/^src\/sim\.ts$/, 'Wagons?', 'node test/lab.js 4 --set wagon.on=false'],
  [
    /^src\/sim\.ts$/,
    'A new mechanic?',
    'its plan in test/strategies.js, then node test/lab.js 2,4 --suite strategies --vs origin/main',
  ],
];

const git = (...a) =>
  cp
    .execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] })
    .split('\n')
    .filter(Boolean);
const quit = (why) => {
  console.error(why);
  process.exit(2);
};
const split = (name) => {
  const [t, part] = name.split('/');
  const T = TESTS[t];
  if (!T || (part && !T.parts?.includes(part))) {
    quit(`There is no test ${name}. Known: ${Object.keys(TESTS).join(' ')}`);
  }
  return !part && T.parts ? T.parts.map((p) => `${t}/${p}`) : [name];
};

function choose(argv) {
  const more = [];
  const o = { vs: 'origin/main' };
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i];
    if (a === '--vs') o.vs = argv[++i];
    else if (a === '--only' || a === '--list') o[a.slice(2)] = true;
    else if (a.startsWith('-')) quit(`Unknown option ${a}`);
    else more.push(...split(a));
  }
  if (o.only) {
    if (!more.length) quit('--only needs the names of tests');
    return { ...o, names: [...new Set(more)], files: [], bare: [] };
  }
  let base;
  try {
    [base] = git('merge-base', o.vs, 'HEAD');
  } catch {
    quit(`Cannot compare with ${o.vs}. Try: git fetch origin main`);
  }
  const files = [
    ...new Set([...git('diff', '--name-only', base), ...git('ls-files', '--others', '--exclude-standard')]),
  ];
  const names = new Set(more);
  const bare = [];
  for (const f of files) {
    const hit = WHEN.filter(([re]) => re.test(f)).flatMap(([, t]) => t.split(' '));
    const own = f.match(/^test\/(\w+)\.js$/)?.[1];
    if (TESTS[own]) hit.push(own);
    hit.flatMap(split).forEach((n) => names.add(n));
    if (!hit.length && /^(src|public|worker|tools|test)\//.test(f) && fs.existsSync(path.join(root, f))) {
      bare.push(f);
    }
    if (/\.(ts|js)$/.test(f)) names.add('lint'); // every script, but it does not count as a test of its own
  }
  return { ...o, names: [...names], files, bare };
}

function outputFolder() {
  const chosen = process.env.VERIFY_OUT;
  if (!chosen) return fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-verify-'));
  fs.mkdirSync(chosen, { recursive: true });
  return path.resolve(chosen);
}

function run(name, dir) {
  const [t, part] = name.split('/');
  const T = TESTS[t];
  const out = path.join(dir, name.replace('/', '-'));
  const log = path.join(out, 'log.txt');
  fs.mkdirSync(out, { recursive: true });
  const args = [...(T.args || []).map((a) => (a === OUT ? out : a)), ...(part ? [part] : [])];
  const from = Date.now();
  const fd = fs.openSync(log, 'w');
  return new Promise((done) => {
    const p = cp.spawn(process.execPath, [path.join(import.meta.dirname, `${t}.js`), ...args], {
      cwd: root,
      stdio: ['ignore', fd, fd],
      timeout: LIMIT,
    }); // to a file, so nothing is lost when a test ends at once
    p.on('close', (code, signal) => {
      fs.closeSync(fd);
      const text = fs.readFileSync(log, 'utf8').trimEnd().split('\n');
      const bad = text.filter((l) => /^\s*FAIL/.test(l));
      if (signal) bad.push(`stopped (${signal}) after ${Math.round((Date.now() - from) / 1000)} s`);
      else if (code && !bad.length) bad.push(...text.slice(-8));
      const checks = text.filter((l) => /^\s*ok\b/.test(l)).length;
      if (!checks && !bad.length) bad.push('it checked nothing');
      done({ name, good: !bad.length, checks, bad, log, secs: Math.round((Date.now() - from) / 1000) });
    });
  });
}

(async () => {
  const { names, files, bare, vs, list, only } = choose(process.argv.slice(2));
  const of = (n) => {
    const [t, part] = n.split('/');
    return { ...TESTS[t], ...TESTS[t].own?.[part] };
  };
  const cores = (n) => Math.min(CORES, of(n).cores || 1);
  const say = () => {
    if (bare.length) console.log(`\nNo test for: ${bare.join(', ')}`);
    const ask = ASK.filter(([re]) => files.some((f) => re.test(f)));
    if (ask.length) {
      console.log(
        `\nNot run, as only you know whether they apply:\n${ask.map(([, q, a]) => `  ${q} ${a}`).join('\n')}`,
      );
    }
  };
  if (!only) console.log(`${files.length} files differ from ${vs}`);
  console.log(names.length ? `Tests: ${names.join(' ')}\n` : 'Nothing here needs a test');
  if (list || !names.length) return say();
  if (names.some((n) => of(n).needs) && !fs.existsSync(path.join(root, 'node_modules', 'wrangler'))) {
    quit('relay and stats need Wrangler: run npm ci first');
  }
  if (names.some((n) => of(n).built)) {
    await build();
    process.env.SKIRMISH_BUILT = '1'; // so that the tests do not each do it again (serve.js)
  }
  const dir = outputFolder();
  const wait = [...names].sort((a, b) => cores(b) - cores(a) || of(b).secs - of(a).secs);
  const got = [];
  const from = Date.now();
  let used = 0;
  await new Promise((end) => {
    const next = () => {
      if (!wait.length && !used) return end();
      for (let i = 0; i < wait.length;) {
        const n = wait[i];
        const c = cores(n);
        if (used && used + c > CORES + 1e-9) {
          i++;
          continue;
        }
        wait.splice(i, 1);
        used += c;
        run(n, dir).then((r) => {
          used = Math.max(0, used - c);
          if (used < 1e-6) used = 0;
          got.push(r);
          console.log(
            `${r.good ? 'ok  ' : 'FAIL'} ${r.name}: ${r.checks} checks, ${r.secs} s${
              r.good
                ? ''
                : '\n' +
                  r.bad
                    .slice(0, 12)
                    .map((l) => '       ' + l.trim().slice(0, 300))
                    .join('\n') +
                  `\n       ${r.log}`
            }`,
          );
          next();
        });
      }
    };
    next();
  });
  const bad = got.filter((r) => !r.good);
  console.log(
    `\n${bad.length ? `FAIL ${bad.map((r) => r.name).join(' ')}. The other ${got.length - bad.length} passed` : `All ${got.length} passed`}, in ${Math.round((Date.now() - from) / 1000)} s. Logs and screenshots: ${dir}`,
  );
  say();
  if (bad.length) process.exitCode = 1;
})();
