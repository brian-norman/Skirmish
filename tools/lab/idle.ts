// How long does someone who never touches the controls last? node tools/lab/idle.ts
import cp from 'node:child_process';
import * as Sim from '../../src/sim.ts';
import { playWhile } from './playing.ts';

const LEVELS = ['easy', 'normal', 'hard'];
const WARS = 8;
const LAST_DAY = 20;
/** No war begins after so long. */
const TIME_LIMIT_MS = 40_000;

/** The days on which the player of seat 0 fell, who does nothing, among computers of this level. */
function daysOfFalling(level: string) {
  const days: string[] = [];
  const began = Date.now();
  for (let i = 0; i < WARS && Date.now() - began < TIME_LIMIT_MS; i++) {
    const s = Sim.create({ players: 4, seed: 300 + i * 31 });
    playWhile(s, () => s.players[0].alive && s.day < LAST_DAY, { level });
    days.push((s.t / Sim.RULES.daySeconds).toFixed(1));
  }
  return days;
}

/** Only given to the processes that play. */
const levelToPlay = process.argv[2];
if (levelToPlay) console.log(levelToPlay, 'idle player falls on day', daysOfFalling(levelToPlay).join(' '));
else {
  for (const level of LEVELS) {
    cp.spawn(process.execPath, [import.meta.filename, level], { stdio: 'inherit' });
  }
}
