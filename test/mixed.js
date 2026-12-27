// A browser given some old files and some new ones must sort itself out. node test/mixed.js
const { chromium } = require('playwright'), ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', 'mixed:', n); if (!v) process.exitCode = 1; };
(async () => { const srv = await require('./serve.js')(), b = await chromium.launch(), url = `http://localhost:${srv.address().port}/`;
  for (const [name, spoil] of [['an old file from before build codes', t => t.replace(/\nglobalThis\.build[^\n]*/, '')], ['a file from another build', t => t.replace(/build\?\.\('[^']*'/, "build?.('other'")]]) {
    const p = await b.newPage(); let served = 0, loads = 0; p.on('load', () => loads++);
    await p.route('**/sim.js', async r => { const res = await r.fetch(), t = await res.text(); served++; await r.fulfill({ response: res, body: served < 3 ? spoil(t) : t }); });
    await p.goto(url); ok(name + ' is noticed', await p.evaluate(() => document.documentElement.classList.contains('stale'))); for (let i = 0; i < 80 && loads < 3; i++) await p.waitForTimeout(250); await p.waitForTimeout(3000); // and no fourth load
    ok('it settles once the files agree', loads === 3 && await p.evaluate(() => !document.documentElement.classList.contains('stale')) && await p.isVisible('#soloBtn')); await p.close(); }
  const p = await b.newPage(); let loads = 0; p.on('load', () => loads++); await p.goto(url); await p.waitForTimeout(3500); ok('matching files load once', loads === 1); await b.close(); srv.close(); })();
