// Which tests does this change need? Picks them by the files that differ from another commit, and runs them side by side.
//   node test/verify.js                     what the change needs
//   node test/verify.js net/teams same      that, and these as well. A part of a test comes after a slash
//   node test/verify.js --only play feel    just these
//   node test/verify.js --list              say what would run, and run nothing
//   node test/verify.js --vs HEAD~1         another commit to compare with than origin/main. Work not yet committed always counts
// Every log and screenshot goes to a folder of its own outside the repository, named at the end.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), root = path.join(__dirname, '..');
const CORES = os.availableParallelism(), LIMIT = 15 * 60e3;

// cores: how much of the machine it takes; ALL runs by itself. secs: roughly how long, only so that the longest start first. args: what follows the name of the
// script, where OUT is the folder for screenshots. parts: run side by side, each by its own name. needs: npm packages.
const ALL = Infinity, OUT = '<out>', page = { cores: 1.3, args: [OUT] };
const TESTS = {
  exact: { secs: 9 }, clock: { secs: 1 }, pace: { secs: 1 }, fights: { secs: 17 }, cargo: { secs: 15 }, maps: { secs: 45, parts: ['shore', 'isles', 'worlds', 'land', 'ways'] }, teams: { secs: 9, cores: 3, args: ['2'] }, lab: { secs: 3, cores: 2, args: ['check'] },
  missions: { secs: 260, cores: ALL }, cast: { secs: 60, cores: ALL }, same: { secs: 60, cores: ALL },
  mixed: { ...page, secs: 28, args: [] }, music: { ...page, secs: 91, args: [] }, play: { ...page, secs: 37 }, feel: { ...page, secs: 20 }, endgame: { ...page, secs: 23 }, campaign: { ...page, secs: 85 },
  first: { ...page, secs: 60, parts: ['botsdesk', 'botsphone', 'desk', 'phone'] }, lesson: { ...page, secs: 130, parts: ['fights', 'desk', 'phone', 'wrong'] },
  net: { ...page, secs: 40, parts: [...fs.readFileSync(path.join(__dirname, 'net.js'), 'utf8').matchAll(/async (\w+)\(h\)/g)].map(m => m[1]) },
  relay: { ...page, secs: 200, cores: 2, needs: true }, stats: { ...page, secs: 110, cores: 2, args: [], needs: true },
};
const pages = Object.keys(TESTS).filter(t => TESTS[t].args?.[0] === OUT && !TESTS[t].needs);
const WHEN = [ // a changed file, and the tests it needs
  [/^public\/sim\.js$/, 'exact fights cargo maps teams lab missions cast first/botsdesk first/botsphone endgame'],
  [/^public\/ai\.js$/, 'exact cargo teams lab missions cast first/botsdesk first/botsphone'],
  [/^public\/coach\.js$/, 'first'], [/^public\/tutorial\.js$/, 'lesson'], [/^public\/campaign\.js$/, 'missions campaign'], [/^public\/faces\.js$/, 'campaign'],
  [/^public\/(main\.js|index\.html|style\.css)$/, 'play feel endgame campaign first/desk first/phone lesson/desk lesson/phone net/codes net/door net/hostBack net/reload stats'],
  [/^public\/render\.js$/, 'play feel endgame campaign lesson/desk'], [/^public\/guide\.js$/, 'play'], [/^public\/(music|songs)\.js$/, 'music'],
  [/^public\/(net|relay-client)\.js$/, 'pace net relay'], [/^worker\/(relay|war)\.mjs$/, 'clock pace net relay'], [/^(public\/stats\.js|worker\/(stats\.mjs|queries\.sql))$/, 'stats'],
  [/^(worker\/build\.js|public\/(index\.html|icon\.svg|favicon\.ico|apple-touch-icon\.png))$/, 'mixed'], [/^(wrangler\.jsonc|package(-lock)?\.json)$/, 'relay stats mixed'],
  [/^test\/(lab|metrics|strategies)\.js$/, 'lab'], [/^test\/serve\.js$/, pages.join(' ')], [/^test\/room\.js$/, 'net'],
];
// What no file name tells. Printed, not run: only whoever made the change knows whether it applies.
const ASK = [
  [/^public\/render\.js$/, 'More to draw, or meant to be faster?', 'node test/frames.js origin/main'],
  [/^public\/(sim|ai)\.js$/, 'Only meant to be faster?', 'node test/verify.js --only same, then node test/speed.js origin/main'],
  [/^public\/(sim|ai)\.js$/, 'Does it change how wars go?', 'node test/improve.js --vs origin/main, and decide by .claude/rules/measuring.md'],
  [/^public\/ai\.js$/, 'Does the computer decide differently?', 'node test/brains.js --level hard, and --only same with the old sim.js: the campaign must not notice'],
  [/^public\/sim\.js$/, 'Teams, or who counts as a rival? Conceding?', 'node test/verify.js --only net/teams net/coop net/concede'],
  [/^public\/sim\.js$/, 'Maps, water or ways round?', 'node test/bias.js and node test/fair.js'],
  [/^public\/sim\.js$/, 'Wagons, harbours or boats?', 'node test/lab.js 2,4 --shape sea --set harbour.on=false'],
  [/^public\/sim\.js$/, 'A new mechanic?', 'its plan in test/strategies.js, then node test/lab.js 2,4 --suite strategies --vs origin/main'],
];

const git = (...a) => cp.execFileSync('git', a, { cwd: root, encoding: 'utf8', stdio: ['ignore', 'pipe', 'pipe'] }).split('\n').filter(Boolean);
const quit = why => { console.error(why); process.exit(2); };
const split = name => { const [t, part] = name.split('/'), T = TESTS[t]; if (!T || part && !T.parts?.includes(part)) quit(`There is no test ${name}. Known: ${Object.keys(TESTS).join(' ')}`); return !part && T.parts ? T.parts.map(p => `${t}/${p}`) : [name]; };

function choose(argv) {
  const more = [], o = { vs: 'origin/main' };
  for (let i = 0; i < argv.length; i++) { const a = argv[i]; if (a === '--vs') o.vs = argv[++i]; else if (a === '--only' || a === '--list') o[a.slice(2)] = true; else if (a.startsWith('-')) quit(`Unknown option ${a}`); else more.push(...split(a)); }
  if (o.only) { if (!more.length) quit('--only needs the names of tests'); return { ...o, names: [...new Set(more)], files: [], bare: [] }; }
  let base; try { [base] = git('merge-base', o.vs, 'HEAD'); } catch { quit(`Cannot compare with ${o.vs}. Try: git fetch origin main`); }
  const files = [...new Set([...git('diff', '--name-only', base), ...git('ls-files', '--others', '--exclude-standard')])], names = new Set(more), bare = [];
  for (const f of files) {
    const hit = WHEN.filter(([re]) => re.test(f)).flatMap(([, t]) => t.split(' ')), own = f.match(/^test\/(\w+)\.js$/)?.[1]; if (TESTS[own]) hit.push(own);
    hit.flatMap(split).forEach(n => names.add(n)); if (!hit.length && /^(public|worker|test)\//.test(f) && fs.existsSync(path.join(root, f))) bare.push(f);
  }
  return { ...o, names: [...names], files, bare };
}

function run(name, dir) {
  const [t, part] = name.split('/'), T = TESTS[t], out = path.join(dir, name.replace('/', '-')), log = path.join(out, 'log.txt'); fs.mkdirSync(out);
  const args = [...(T.args || []).map(a => a === OUT ? out : a), ...part ? [part] : []], from = Date.now(), fd = fs.openSync(log, 'w');
  return new Promise(done => {
    const p = cp.spawn(process.execPath, [path.join(__dirname, `${t}.js`), ...args], { cwd: root, stdio: ['ignore', fd, fd], timeout: LIMIT }); // to a file, so nothing is lost when a test ends at once
    p.on('close', (code, signal) => { fs.closeSync(fd); const text = fs.readFileSync(log, 'utf8').trimEnd().split('\n'), bad = text.filter(l => /^\s*FAIL/.test(l));
      if (signal) bad.push(`stopped (${signal}) after ${Math.round((Date.now() - from) / 1000)} s`); else if (code && !bad.length) bad.push(...text.slice(-8));
      const checks = text.filter(l => /^\s*ok\b/.test(l)).length; if (!checks && !bad.length) bad.push('it checked nothing');
      done({ name, good: !bad.length, checks, bad, log, secs: Math.round((Date.now() - from) / 1000) }); });
  });
}

(async () => {
  const { names, files, bare, vs, list, only } = choose(process.argv.slice(2)), of = n => TESTS[n.split('/')[0]], cores = n => Math.min(CORES, of(n).cores || 1);
  const say = () => { if (bare.length) console.log(`\nNo test for: ${bare.join(', ')}`); const ask = ASK.filter(([re]) => files.some(f => re.test(f))); if (ask.length) console.log(`\nNot run, as only you know whether they apply:\n${ask.map(([, q, a]) => `  ${q} ${a}`).join('\n')}`); };
  if (!only) console.log(`${files.length} files differ from ${vs}`); console.log(names.length ? `Tests: ${names.join(' ')}\n` : 'Nothing here needs a test'); if (list || !names.length) return say();
  if (names.some(n => of(n).needs) && !fs.existsSync(path.join(root, 'node_modules', 'wrangler'))) quit('relay and stats need Wrangler: run npm ci first');
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-verify-')), wait = [...names].sort((a, b) => cores(b) - cores(a) || of(b).secs - of(a).secs), got = [], from = Date.now(); let used = 0;
  await new Promise(end => { const next = () => {
    if (!wait.length && !used) return end();
    for (let i = 0; i < wait.length;) { const n = wait[i], c = cores(n); if (used && used + c > CORES + 1e-9) { i++; continue; } wait.splice(i, 1); used += c;
      run(n, dir).then(r => { used = Math.max(0, used - c); if (used < 1e-6) used = 0; got.push(r); console.log(`${r.good ? 'ok  ' : 'FAIL'} ${r.name}: ${r.checks} checks, ${r.secs} s${r.good ? '' : '\n' + r.bad.slice(0, 12).map(l => '       ' + l.trim().slice(0, 300)).join('\n') + `\n       ${r.log}`}`); next(); }); }
  }; next(); });
  const bad = got.filter(r => !r.good); console.log(`\n${bad.length ? `FAIL ${bad.map(r => r.name).join(' ')}. The other ${got.length - bad.length} passed` : `All ${got.length} passed`}, in ${Math.round((Date.now() - from) / 1000)} s. Logs and screenshots: ${dir}`);
  say(); if (bad.length) process.exitCode = 1;
})();
