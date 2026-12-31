// The game's own files at another commit, for the scripts that compare versions of the game.
// They are modules in src/. Up to a point in the history they were CommonJS scripts in public/, and those still load here, so
// that the game can be compared with itself across that change.
import cp from 'node:child_process';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

const ROOT = path.join(import.meta.dirname, '../..');
const LAYOUTS = [
  { folder: 'src', extension: '.ts', type: 'module' },
  { folder: 'public', extension: '.js', type: 'commonjs' },
];
// Loads both kinds, and at once, so that whoever compares does not have to wait for it.
const require = createRequire(import.meta.url);

export const NOW = path.join(ROOT, 'src');

const layoutOf = (file) => LAYOUTS.find(({ extension }) => extension === path.extname(file));

function show(ref, file) {
  try {
    return cp.execFileSync('git', ['show', `${ref}:${file}`], {
      cwd: ROOT,
      encoding: 'utf8',
      maxBuffer: 1e8,
      stdio: ['ignore', 'pipe', 'ignore'],
    });
  } catch {
    return null;
  }
}

// The files of some of the game's modules at a commit, or as they are now without one: [{ file: 'sim.ts', text }].
export function sourcesOf(ref, names) {
  if (!ref) {
    return names.map((name) => ({
      file: `${name}.ts`,
      text: fs.readFileSync(path.join(NOW, `${name}.ts`), 'utf8'),
    }));
  }
  for (const { folder, extension } of LAYOUTS) {
    const files = names.map((name) => ({
      file: name + extension,
      text: show(ref, `${folder}/${name}${extension}`),
    }));
    if (files.every(({ text }) => text !== null)) return files;
  }
  throw new Error(`There is no ${names.join(', ')} at ${ref}, neither in src/ nor in public/`);
}

// Puts such files in a folder, which has to say what kind they are before Node can load them.
export function put(files, folder) {
  fs.mkdirSync(folder, { recursive: true });
  for (const { file, text } of files) fs.writeFileSync(path.join(folder, file), text);
  const { type } = layoutOf(files[0].file);
  fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ type }));
}

// A module that passes on another one, so that a version of one file can be used with a version of another.
export function passOn(from, to) {
  const url = JSON.stringify(pathToFileURL(from).href);
  if (layoutOf(to).type === 'commonjs') {
    fs.writeFileSync(to, `module.exports = require(${JSON.stringify(from)});\n`);
  } else if (layoutOf(from).type === 'module') {
    fs.writeFileSync(to, `export * from ${url};\n`);
  } else {
    const names = Object.keys(require(from)).join(', ');
    fs.writeFileSync(to, `import all from ${url};\nexport const { ${names} } = all;\n`);
  }
}

// One of the game's modules from a folder: NOW, or one filled by `put`. Every folder has a copy of its own, with its own RULES.
export function load(folder, name) {
  const file = LAYOUTS.map(({ extension }) => path.join(folder, name + extension)).find(fs.existsSync);
  if (!file) throw new Error(`There is no ${name} in ${folder}`);
  return require(file);
}

// A script of somebody's own, which may be of either kind.
export function loadScript(file) {
  const script = require(path.resolve(file));
  return script.default ?? script;
}
