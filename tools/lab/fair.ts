// Does one seat keep winning the same map? Each map is fought several times with other dice.
// node tools/lab/fair.ts [players] [shape|-] [climate|-] [maps] [wars on each] [level]
import cp from 'node:child_process';
import * as Sim from '../../src/sim.ts';
import type { ClimateName, CreateOptions, PlayerId, ShapeName } from '../../src/sim/types.ts';
import { playWhile } from './playing.ts';

const PROCESSES = 4;
const LAST_DAY = 25;
/** In place of a shape or climate: any. */
const ANY = '-';

/** How a war went. */
interface Result {
  /** Who won, or null if it was never decided. */
  winner: PlayerId | null;
  days: number;
  /** The day on which the first player was out, or 0 if nobody was. */
  firstOut: number;
}

/** `part` is only given to the processes that play. */
const [, , players = '4', shape = ANY, climate = ANY, maps = '8', warsPerMap = '8', level = 'normal', part] =
  process.argv;

/** One war on a map, with dice of its own. */
function playWar(options: CreateOptions, map: number, war: number): Result {
  const s = Sim.create(options);
  s.rng = war * 104729 + map;
  let firstOut = 0;
  const afterStep = () => {
    if (!firstOut && s.players.some((player) => !player.alive)) firstOut = s.t / Sim.RULES.daySeconds;
  };
  playWhile(s, () => s.day < LAST_DAY, { level, afterStep });
  return { winner: s.over, days: s.t / Sim.RULES.daySeconds, firstOut };
}

/** This process's share of the maps: the results on each. */
function playMaps(first: number): Result[][] {
  const results: Result[][] = [];
  for (let map = first; map < +maps; map += PROCESSES) {
    const options: CreateOptions = { players: +players, seed: 4000 + map * 131, human: false };
    // Whatever was typed. A name that does not exist fails in `create`.
    if (shape !== ANY) options.shape = shape as ShapeName;
    if (climate !== ANY) options.climate = climate as ClimateName;
    results.push(Array.from({ length: +warsPerMap }, (_, war) => playWar(options, map, war)));
  }
  return results;
}

/** Of all pairs of wars on one map that were both decided: how many there are, and in how many the same seat won. */
function countPairs(resultsByMap: Result[][]) {
  let pairs = 0;
  let sameWinner = 0;
  for (const results of resultsByMap) {
    const winners = results.map(({ winner }) => winner).filter((winner) => winner !== null);
    winners.forEach((winner, i) => {
      pairs += i;
      sameWinner += winners.slice(0, i).filter((other) => other === winner).length;
    });
  }
  return { pairs, sameWinner };
}

/** What lies this share of the way through numbers in their order, in words. */
const at = (sorted: number[], share: number) => sorted[Math.floor(sorted.length * share)].toFixed(1);

/** Prints one line about all the wars. */
function report(resultsByMap: Result[][]) {
  const { pairs, sameWinner } = countPairs(resultsByMap);
  const all = resultsByMap.flat();
  const days = all.map((result) => result.days).sort((a, b) => a - b);
  const firstOut = all.map((result) => result.firstOut).sort((a, b) => a - b);
  const unfinished = all.filter(({ winner }) => winner === null).length;
  console.log(
    [`${players}p`, shape, climate, level].join(' '),
    '| same winner',
    `${((sameWinner / pairs) * 100).toFixed(0)}% (fair ${(100 / +players).toFixed(0)})`,
    '| days',
    at(days, 0.25),
    at(days, 0.5),
    at(days, 0.75),
    '| first out',
    at(firstOut, 0.5),
    '| unfinished',
    `${unfinished}/${all.length}`,
  );
}

/** Has another process play its share of the maps. */
const playElsewhere = (index: number) =>
  new Promise<Result[][]>((resolve) => {
    const args = [import.meta.filename, players, shape, climate, maps, warsPerMap, level, String(index)];
    const child = cp.spawn(process.execPath, args, { stdio: ['ignore', 'pipe', 'inherit'] });
    let output = '';
    child.stdout.on('data', (data) => (output += data));
    child.on('close', () => resolve(JSON.parse(output)));
  });

if (part === undefined) {
  const shares = await Promise.all(Array.from({ length: PROCESSES }, (_, index) => playElsewhere(index)));
  report(shares.flat());
} else {
  console.log(JSON.stringify(playMaps(+part)));
}
