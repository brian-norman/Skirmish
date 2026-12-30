// A browser given some old files and some new ones must sort itself out, with the copy worker/build.js makes. node test/mixed.js
const { chromium } = require('playwright'),
  ok = (n, v) => {
    console.log(v ? 'ok  ' : 'FAIL', 'mixed:', n);
    if (!v) process.exitCode = 1;
  };
const fs = require('fs'),
  os = require('os'),
  path = require('path'),
  build = require('../worker/build.js'),
  root = path.join(__dirname, '..', 'public'),
  dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-build-')),
  at = (...f) => path.join(dir, ...f),
  text = (...f) => fs.readFileSync(at(...f), 'utf8');
const codes = (d) =>
    fs
      .readdirSync(at(d))
      .filter((f) => f.endsWith('.js'))
      .map((f) =>
        text(d, f)
          .match(/globalThis\.build\?\.\('(\w+)'\)/g)
          ?.join(),
      ),
  kept = (d, src) =>
    fs
      .readdirSync(src)
      .every((f) =>
        /\.js$|html$/.test(f)
          ? text(d, f).length > 100
          : fs.readFileSync(at(d, f)).equals(fs.readFileSync(path.join(src, f))),
      ); // pictures and styles as they were
{
  const code = build(root, at('dist')),
    all = codes('dist');
  ok(
    'every script and the page carry one build code',
    all.length > 9 &&
      all.every((c) => c === `globalThis.build?.('${code}')`) &&
      text('dist', 'index.html').includes(`mine = '${code}'`),
  );
  ok(
    'and nothing is lost',
    kept('dist', root) && fs.readdirSync(at('dist')).length === fs.readdirSync(root).length,
  );
  fs.cpSync(root, at('src'), { recursive: true });
  ok('the same files get the same code', build(at('src'), at('two')) === code);
  for (const f of ['ai.js', 'sim.js'])
    fs.appendFileSync(at('src', f), "globalThis.build?.('0ld'); // written by test/stamp.js\n".repeat(2));
  ok(
    'stamps left over from an old branch are cleaned away',
    build(at('src'), at('two')) === code && codes('two').every((c) => c === all[0]),
  );
  fs.appendFileSync(at('src', 'style.css'), '/**/');
  fs.rmSync(at('src', 'icon.svg'));
  const next = build(at('src'), at('two'));
  ok('any change gets a new code', next !== code && codes('two').every((c) => c.includes(next)));
  ok(
    'and what is gone from the game goes from the copy',
    !fs.existsSync(at('two', 'icon.svg')) && !fs.readdirSync(dir).some((f) => f.endsWith('.tmp')),
  );
  fs.writeFileSync(at('src', 'index.html'), 'x');
  let threw = false;
  try {
    build(at('src'), at('two'));
  } catch {
    threw = true;
  }
  ok('a page that could not check is never built', threw && text('two', 'index.html').includes(next));
}
(async () => {
  const srv = await require('./serve.js')(at('dist')),
    plain = await require('./serve.js')(),
    b = await chromium.launch(),
    url = `http://localhost:${srv.address().port}/`;
  for (const [name, spoil] of [
    ['an old file from before build codes', (t) => t.replace(/\nglobalThis\.build[^\n]*/, '')],
    ['a file from another build', (t) => t.replace(/build\?\.\('[^']*'/, "build?.('other'")],
  ]) {
    const p = await b.newPage();
    let served = 0,
      loads = 0;
    p.on('load', () => loads++);
    await p.route('**/sim.js', async (r) => {
      const res = await r.fetch(),
        t = await res.text();
      served++;
      await r.fulfill({ response: res, body: served < 3 ? spoil(t) : t });
    });
    await p.goto(url);
    ok(name + ' is noticed', await p.evaluate(() => document.documentElement.classList.contains('stale')));
    for (let i = 0; i < 80 && loads < 3; i++) await p.waitForTimeout(250);
    await p.waitForTimeout(3000); // and no fourth load
    ok(
      'it settles once the files agree',
      loads === 3 &&
        (await p.evaluate(() => !document.documentElement.classList.contains('stale'))) &&
        (await p.isVisible('#soloBtn')),
    );
    await p.close();
  }
  const p = await b.newPage();
  let loads = 0;
  p.on('load', () => loads++);
  await p.goto(url);
  await p.waitForTimeout(3500);
  ok('matching files load once', loads === 1);
  loads = 0;
  await p.goto(`http://localhost:${plain.address().port}/`);
  await p.waitForTimeout(3500);
  ok(
    'public/ itself has no codes, and loads once too',
    loads === 1 &&
      (await p.isVisible('#menu')) &&
      !fs
        .readdirSync(root)
        .some(
          (f) =>
            f.endsWith('.js') && fs.readFileSync(path.join(root, f), 'utf8').includes('globalThis.build'),
        ),
  );
  await b.close();
  srv.close();
  plain.close();
  fs.rmSync(dir, { recursive: true });
})();
