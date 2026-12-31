// Two versions of the computer at one table: playing the wars on every core, and what they say about which is better.
import cp from 'node:child_process';
import fs from 'node:fs';
import os from 'node:os';
import path from 'node:path';
import type { MapResult, Share, Table } from './one-table.ts';
import { mainFile, NOW, passOn, put, sourcesOf, type SourceFile } from '../versions.ts';

const PLAYER = path.join(import.meta.dirname, 'one-table.ts');

/** How a version did, over many maps. */
export interface Judgement {
  /** How much more than an even share the new side won, and the standard error of that. */
  gain: number;
  error: number;
  /** Its wins against an even share, and how far out that could be, 95%. */
  share: number;
  margin: number;
  /** How long a typical war took. */
  minutes: number;
}

/** One process, which plays its share of the maps. */
const playShare = (share: Share) =>
  new Promise<MapResult[]>((resolve, reject) => {
    const args = [PLAYER, JSON.stringify(share)];
    cp.execFile(process.execPath, args, { maxBuffer: 1e8 }, (error, output, complaints) => {
      if (error) reject(new Error(complaints || error.message));
      else resolve(JSON.parse(output));
    });
  });

/** Plays these maps, on every core. */
export async function compareMaps(table: Table, { from, to }: { from: number; to: number }) {
  const processes = os.availableParallelism();
  const shares = Array.from({ length: processes }, (_, i) =>
    playShare({ ...table, from: from + i, by: processes, to }),
  );
  return (await Promise.all(shares)).flat();
}

/** What the maps say. */
export function judge(results: MapResult[]): Judgement {
  const n = results.length;
  const gain = results.reduce((sum, result) => sum + result.gain, 0) / n;
  const squares = results.reduce((sum, result) => sum + (result.gain - gain) ** 2, 0);
  const deviation = Math.sqrt(squares / Math.max(1, n - 1));
  const minutes = results.flatMap((result) => result.minutes).sort((a, b) => a - b);
  return {
    gain,
    error: deviation / Math.sqrt(n),
    share: 1 + gain,
    margin: (1.96 * deviation) / Math.sqrt(n),
    // Two wars for every map, so this is the middle one.
    minutes: minutes[n],
  };
}

/** A folder with another version of the computer, and a sim.ts that passes on today's, as both play in one war. `drop` deletes it. */
export function otherVersion(ref: string) {
  const folder = fs.mkdtempSync(path.join(os.tmpdir(), 'brains-'));
  put(fs.existsSync(ref) ? withOwnFile(ref) : sourcesOf(ref === 'now' ? null : ref), folder);
  passOn(mainFile(NOW, 'sim'), mainFile(folder, 'sim'));
  return { folder, drop: () => fs.rmSync(folder, { recursive: true }) };
}

/** Somebody's own ai.ts among the other files of today, or an ai.js from before those, which needs only a simulation. */
function withOwnFile(own: string): SourceFile[] {
  const extension = path.extname(own);
  const ai = { file: `ai${extension}`, text: fs.readFileSync(own, 'utf8') };
  if (extension === '.js') return [ai, { file: 'sim.js', text: '' }];
  return [...sourcesOf(null).filter(({ file }) => file !== ai.file), ai];
}
