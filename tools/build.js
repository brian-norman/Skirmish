// Puts the game in dist/, which is what Cloudflare serves: public/ as it is, with one build code written into the page and
// the end of every script. While an update spreads, a browser can be handed old and new files together; the page compares
// the codes and loads itself again if they differ. Wrangler runs this by itself (`build` in wrangler.jsonc), so nobody has to.
const fs = require('fs'),
  path = require('path'),
  crypto = require('crypto');
const line = /(\nglobalThis\.build\?\.\('[^']*'\);[^\n]*)+\n*$/,
  page = /(const mine = ')[^']*'/; // `line` also takes away a stamp from the days when they were kept in git
function build(from, to) {
  const files = fs
      .readdirSync(from, { recursive: true })
      .filter((f) => fs.statSync(path.join(from, f)).isFile())
      .sort(),
    hash = crypto.createHash('sha256'),
    made = {};
  for (const f of files) {
    let t = fs.readFileSync(path.join(from, f));
    if (f.endsWith('.js')) t = t.toString().replace(line, '\n');
    made[f] = t;
    hash.update(f + '\0' + t.length + '\0').update(t);
  }
  const code = hash.digest('hex').slice(0, 8);
  for (const f of files)
    if (f.endsWith('.js'))
      made[f] =
        made[f].replace(/\n*$/, '') + `\nglobalThis.build?.('${code}'); // written by worker/build.js\n`;
  if (!page.test(made['index.html'])) throw new Error('index.html has no place for the build code'); // better no update than one that cannot tell
  made['index.html'] = made['index.html'].toString().replace(page, `$1${code}'`);
  // Several copies of wrangler may do this at once, and one may be serving: only touch what changed, and swap each file in whole.
  const spare = `${to}.${process.pid}.tmp`;
  fs.mkdirSync(to, { recursive: true });
  for (const f of fs.readdirSync(to, { recursive: true }))
    if (!(f in made) && fs.statSync(path.join(to, f), { throwIfNoEntry: false })?.isFile())
      fs.rmSync(path.join(to, f), { force: true });
  for (const f of files) {
    const file = path.join(to, f),
      t = Buffer.from(made[f]);
    if (fs.existsSync(file) && fs.readFileSync(file).equals(t)) continue;
    fs.mkdirSync(path.dirname(file), { recursive: true });
    fs.writeFileSync(spare, t);
    fs.renameSync(spare, file);
  }
  return code;
}
if (require.main === module) {
  const root = path.join(__dirname, '..');
  console.log('build', build(path.join(root, 'public'), path.join(root, 'dist')));
}
module.exports = build;
