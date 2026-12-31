// The game's own files at another commit, for the scripts that compare versions of the game.
// They are modules in src/. Up to a point in the history they were CommonJS scripts in public/, and those still load here, so
// that the game can be compared with itself across that change.
import cp from 'node:child_process';
import crypto from 'node:crypto';
import fs from 'node:fs';
import { createRequire } from 'node:module';
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import type * as AIModule from '../../src/ai.ts';
import type * as CampaignModule from '../../src/campaign.ts';
import type * as SimModule from '../../src/sim.ts';

/** The modules of the game that can be loaded from another version, by the name of their main file. An older one may lack what is newer. */
export interface GameModules {
  sim: typeof SimModule;
  ai: typeof AIModule;
  campaign: typeof CampaignModule;
}
/** One of the game's own files: its path in src/, such as `sim/rules.ts`. */
export interface SourceFile {
  file: string;
  text: string;
}
/** How the game's files lie in the repository. */
interface Layout {
  folder: string;
  extension: string;
  type: 'module' | 'commonjs';
}

const ROOT = path.join(import.meta.dirname, '../..');
const LAYOUTS: Layout[] = [
  { folder: 'src', extension: '.ts', type: 'module' },
  { folder: 'public', extension: '.js', type: 'commonjs' },
];
/** Loads both kinds, and at once, so that whoever compares does not have to wait for it. */
const require = createRequire(import.meta.url);

/** The folder of the game as it is now. */
export const NOW = path.join(ROOT, 'src');

/** Which of the two a file belongs to. It must be one that this module has named. */
const layoutOf = (file: string) => LAYOUTS.find(({ extension }) => extension === path.extname(file))!;

/** What git answers. */
const git = (...args: string[]) =>
  cp.execFileSync('git', args, {
    cwd: ROOT,
    encoding: 'utf8',
    maxBuffer: 1e8,
    stdio: ['ignore', 'pipe', 'inherit'],
  });

/** A short name for some texts: the same for the same ones, and for no others. */
export const hashOf = (...texts: (string | number)[]) =>
  crypto.createHash('sha256').update(texts.join('\0')).digest('hex').slice(0, 12);

/** All scripts of the game at a commit, or as they are now without one. All of them, so that it does not matter how a module is divided into files. */
export function sourcesOf(ref?: string | null): SourceFile[] {
  if (!ref) {
    return fs
      .readdirSync(NOW, { recursive: true, encoding: 'utf8' })
      .filter((file) => path.extname(file) === LAYOUTS[0].extension)
      .sort()
      .map((file) => ({ file, text: fs.readFileSync(path.join(NOW, file), 'utf8') }));
  }
  for (const { folder, extension } of LAYOUTS) {
    const files = git('ls-tree', '-r', '-z', '--name-only', ref, '--', `${folder}/`)
      .split('\0')
      .filter((name) => path.extname(name) === extension);
    if (files.includes(`${folder}/sim${extension}`)) {
      return files.map((name) => ({
        file: path.relative(folder, name),
        text: git('show', `${ref}:${name}`),
      }));
    }
  }
  throw new Error(`There is no simulation at ${ref}, neither in src/ nor in public/`);
}

/** Puts such files in a folder, which has to say what kind they are before Node can load them. */
export function put(files: SourceFile[], folder: string) {
  for (const { file, text } of files) {
    const to = path.join(folder, file);
    fs.mkdirSync(path.dirname(to), { recursive: true });
    fs.writeFileSync(to, text);
  }
  const { type } = layoutOf(files[0].file);
  fs.writeFileSync(path.join(folder, 'package.json'), JSON.stringify({ type }));
}

/**
 * Makes a module that passes on another one, so that a version of one can be used with a version of another. It takes the place of whatever is
 * in `to`. The folder beside it stays, but nobody uses that: the game's modules know each other only by their main file.
 */
export function passOn(from: string, to: string) {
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

/** The main file of one of the game's modules in a folder: `NOW`, or one filled by `put`. */
export function mainFile(folder: string, name: keyof GameModules) {
  const file = LAYOUTS.map(({ extension }) => path.join(folder, name + extension)).find((candidate) =>
    fs.existsSync(candidate),
  );
  if (!file) throw new Error(`There is no ${name} in ${folder}`);
  return file;
}

/** One of the game's modules from such a folder. Every folder has a copy of its own, with its own RULES. */
export const load = <Name extends keyof GameModules>(folder: string, name: Name): GameModules[Name] =>
  require(mainFile(folder, name));

/**
 * The whole game at a commit, built into a new folder under `temporary` and ready to be served. A folder in place of a commit is taken as a
 * copy of the repository, to try something out in. One from when the game was plain scripts in public/ needs no build.
 */
export async function builtAt(ref: string, temporary: string): Promise<string> {
  let from = path.resolve(ref);
  if (!fs.existsSync(path.join(from, 'index.html'))) {
    from = path.join(temporary, 'then');
    fs.mkdirSync(from);
    const archive = path.join(temporary, 'then.tar');
    git('archive', '-o', archive, ref);
    cp.execFileSync('tar', ['-xf', archive, '-C', from]);
  }
  if (!fs.existsSync(path.join(from, 'src'))) return path.join(from, 'public');
  const { build } = await import('../build.ts'); // Vite takes a moment to load, and the other scripts do not need it
  const to = path.join(temporary, 'dist');
  await build({ root: from, to });
  return to;
}

/** What a script of somebody's own exports, which may be of either kind. */
export function loadScript(file: string): unknown {
  const script = require(path.resolve(file));
  return script.default ?? script;
}
