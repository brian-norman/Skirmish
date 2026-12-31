// Puts the game in dist/, which is what Cloudflare serves: index.html and src/ made into one page, one script and one stylesheet
// by Vite (vite.config.ts), and public/ as it is. The script and stylesheet are named after what is in them, so the same
// sources always give the same files, and index.html can tell when it was served without the ones it belongs to.
// Wrangler runs this by itself (`build` in wrangler.jsonc), so nobody has to: node tools/build.ts
import crypto from 'node:crypto';
import fs from 'node:fs';
import path from 'node:path';
import { build as viteBuild } from 'vite';

const ROOT = path.join(import.meta.dirname, '..');
const PAGE = 'index.html';

/** Is there a file of this name, and not a folder? */
const isFile = (file: string) => fs.statSync(file, { throwIfNoEntry: false })?.isFile() ?? false;

/** Every file in a folder and the folders in it, by its path from there. */
const filesIn = (folder: string) =>
  fs
    .readdirSync(folder, { recursive: true, encoding: 'utf8' })
    .filter((name) => isFile(path.join(folder, name)))
    .sort();

/** Better no update than a page that cannot tell when it is out of date. */
function checkPage(folder: string) {
  const page = fs.readFileSync(path.join(folder, PAGE), 'utf8');
  if (!page.includes('id="freshness"')) {
    throw new Error('index.html has lost the script that checks its files');
  }
}

/** Is this file served already, just as it was made now? */
const isAlreadyThere = (made: string, served: string) =>
  isFile(served) && fs.readFileSync(served).equals(fs.readFileSync(made));

/**
 * Several copies of wrangler may do this at once, and one may be serving: only touch what changed, and swap each file in whole.
 * The page goes in after the files it names, and what is no longer used goes last, so whoever is served in between gets a page
 * that works.
 */
function sync(from: string, to: string) {
  const wanted = filesIn(from);
  const pageLast = [...wanted.filter((name) => name !== PAGE), PAGE];
  for (const name of pageLast) {
    const made = path.join(from, name);
    const served = path.join(to, name);
    if (isAlreadyThere(made, served)) continue;
    fs.mkdirSync(path.dirname(served), { recursive: true });
    fs.renameSync(made, served);
  }
  for (const name of filesIn(to)) {
    if (!wanted.includes(name)) fs.rmSync(path.join(to, name), { force: true });
  }
}

interface Places {
  /** The folder with index.html, src/ and public/. */
  root?: string;
  /** Where the game goes. */
  to?: string;
}

/** Makes the game. Without places: this one, into dist/. */
export async function build({ root = ROOT, to = path.join(ROOT, 'dist') }: Places = {}) {
  // Beside the real one, because a file can only be swapped in whole on the same disk.
  const spare = `${to}.${crypto.randomUUID()}.tmp`;
  try {
    await viteBuild({
      root,
      configFile: path.join(ROOT, 'vite.config.ts'),
      logLevel: 'warn',
      build: { outDir: spare, emptyOutDir: true },
    });
    checkPage(spare);
    fs.mkdirSync(to, { recursive: true });
    sync(spare, to);
  } finally {
    fs.rmSync(spare, { recursive: true, force: true });
  }
}

// `import.meta.main` would say this too, but is unknown to older versions of Node, which would then build nothing and say nothing.
const startedByName = fs.realpathSync(process.argv[1] ?? '.') === import.meta.filename;
if (startedByName) {
  await build();
  console.log('The game is in dist/');
}
