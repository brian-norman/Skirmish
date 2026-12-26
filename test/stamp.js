// Marks every script in public/ with one build code, so a browser holding a mix of versions can tell.
// node test/stamp.js        write it (do this before pushing a change to public/)
// node test/stamp.js check  is it up to date?
const fs = require('fs'), path = require('path'), dir = path.join(__dirname, '..', 'public'), crypto = require('crypto');
const line = /\nglobalThis\.build\?\.\('[^']*'\);[^\n]*\n?$/, page = /(const mine = ')[^']*'/;
const files = fs.readdirSync(dir).sort(), bare = Object.fromEntries(files.map(f => { const t = fs.readFileSync(path.join(dir, f), 'utf8'); return [f, f.endsWith('.js') ? t.replace(line, '\n') : t.replace(page, "$1'")]; }));
const code = crypto.createHash('sha256').update(JSON.stringify(bare)).digest('hex').slice(0, 8), old = [];
for (const f of files) { const t = f.endsWith('.js') ? bare[f].replace(/\n*$/, '') + `\nglobalThis.build?.('${code}'); // written by test/stamp.js\n` : bare[f].replace(page, `$1${code}'`);
  if (t !== fs.readFileSync(path.join(dir, f), 'utf8')) { old.push(f); if (process.argv[2] !== 'check') fs.writeFileSync(path.join(dir, f), t); } }
if (process.argv[2] === 'check') { console.log(old.length ? 'FAIL run node test/stamp.js, out of date: ' + old : 'ok   every file carries build ' + code); if (old.length) process.exitCode = 1; } else console.log('build', code);
