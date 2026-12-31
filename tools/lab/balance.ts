// Plays AI-only games headlessly, one process per player count.
//   node tools/lab/balance.ts [games] [level]
import cp from 'node:child_process';
import * as Sim from '../../src/sim.ts';
import { playWhile } from './playing.ts';

const PLAYER_COUNTS = [2, 3, 4, 6, 8];
/** A war that is not over by then counts as unfinished, and no war begins after so long. */
const LAST_DAY = 20;
const TIME_LIMIT_MS = 45_000;

const wars = +process.argv[2] || 4;
const level = process.argv[3] || 'normal';
/** Only given to the processes that play. */
const players = +process.argv[4];

/** Plays wars for this many players, and prints a line about them. */
function measure() {
  const lengths: string[] = [];
  const winsBySeat: Record<number, number> = {};
  let steps = 0;
  let mostTroops = 0;
  let warsWithRiver = 0;
  const began = Date.now();

  for (let i = 0; i < wars && Date.now() - began < TIME_LIMIT_MS; i++) {
    const s = Sim.create({ players, seed: 1000 + i * 77, human: false });
    if (s.river.length > 0) warsWithRiver++;
    const afterStep = () => {
      steps++;
      mostTroops = Math.max(mostTroops, s.troops.length);
      if (s.troops.some((troop) => !(troop.x > 0 && troop.y > 0))) throw new Error('bad position');
    };
    playWhile(s, () => s.day < LAST_DAY, { level, afterStep });

    if (s.over === null) {
      lengths.push(`unfinished(${s.players.filter((player) => player.alive).length} left)`);
    } else {
      lengths.push((s.t / Sim.RULES.daySeconds).toFixed(1));
      winsBySeat[s.over] = (winsBySeat[s.over] || 0) + 1;
    }
  }

  const msPerStep = ((Date.now() - began) / steps).toFixed(2);
  console.log(
    `${players} players | days ${lengths.join(' ')} | wins ${JSON.stringify(winsBySeat)} | rivers ${warsWithRiver}/${lengths.length} | peak troops ${mostTroops} | ${msPerStep} ms/step`,
  );
}

if (players) measure();
else {
  for (const count of PLAYER_COUNTS) {
    const args = [import.meta.filename, String(wars), level, String(count)];
    cp.spawn(process.execPath, args, { stdio: 'inherit' });
  }
}
