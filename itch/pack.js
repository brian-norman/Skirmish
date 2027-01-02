// Makes the file to upload to itch.io: its page (index.html here) and a copy of the game in game/. node itch/pack.js [file.zip]
// Only needs doing again when itch/index.html changes, or to refresh the copy.
const fs = require('fs'), os = require('os'), path = require('path'), cp = require('child_process'), build = require('../worker/build.js');
function pack(to) {
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'skirmish-itch-'));
  try { fs.copyFileSync(path.join(__dirname, 'index.html'), path.join(dir, 'index.html')); build(path.join(__dirname, '..', 'public'), path.join(dir, 'game'));
    fs.rmSync(to, { force: true }); cp.execFileSync('zip', ['-qrX', path.resolve(to), '.'], { cwd: dir }); } finally { fs.rmSync(dir, { recursive: true }); }
}
if (require.main === module) { const to = process.argv[2] || 'skirmish-itch.zip'; pack(to); console.log(to); }
module.exports = pack;
