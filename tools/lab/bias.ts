// Is any seat favoured? Mirror duels, split over 4 processes: node tools/lab/bias.ts
import cp from 'node:child_process';
import * as Sim from '../../src/sim.ts';
import type { State } from '../../src/sim/types.ts';
import { playWhile, STEP_SECONDS } from './playing.ts';

const PROCESSES = 4;
/** Between computers: how many, when one counts as unfinished, and after how long no other begins. */
const DUELS = 25;
const LAST_DAY = 15;
const TIME_LIMIT_MS = 50_000;
/** In the open field. */
const FIELD_BATTLES = 60;
const FIELD_BATTLE_STEPS = 1500;

/** How many duels between computers seat 0 won, seat 1 won, and nobody. */
function playDuels(part: number) {
  const wins = [0, 0, 0];
  const began = Date.now();
  for (let i = 0; i < DUELS && Date.now() - began < TIME_LIMIT_MS; i++) {
    const s = Sim.create({ players: 2, seed: 5000 + i * 13 + part * 999, human: false });
    playWhile(s, () => s.day < LAST_DAY);
    wins[s.over ?? 2]++;
  }
  return wins;
}

/** Takes away all but the troops, and lines them up against each other. */
function clearTheField(s: State) {
  s.walls = [];
  s.structs = [];
  s.river = [];
  s.bridges = [];
  s.woods = [];
  s.hills = [];
  s.coast = [];
  s.lakes = [];
  s.troops.forEach((troop, i) => {
    troop.x = troop.o ? 900 : 600;
    troop.y = 500 + (i % 12) * 13;
  });
}

/** Two equal armies meet halfway, without computers. How often each seat still had somebody at the end. */
function playFieldBattles(part: number) {
  const survived = [0, 0];
  for (let i = 0; i < FIELD_BATTLES; i++) {
    const s = Sim.create({ players: 2, seed: i + part * 100, human: false });
    clearTheField(s);
    for (const seat of [0, 1]) {
      const army = s.troops.filter((troop) => troop.o === seat).map((troop) => troop.id);
      Sim.order(s, seat, army, 750, 575);
    }
    for (let step = 0; step < FIELD_BATTLE_STEPS; step++) {
      Sim.step(s, STEP_SECONDS);
      s.ev.length = 0;
    }
    for (const seat of [0, 1]) if (Sim.troopCount(s, seat) > 0) survived[seat]++;
  }
  return survived;
}

const part = process.argv[2];
if (part === undefined) {
  for (let i = 0; i < PROCESSES; i++) {
    cp.spawn(process.execPath, [import.meta.filename, String(i)], { stdio: 'inherit' });
  }
} else {
  const duels = playDuels(+part);
  const battles = playFieldBattles(+part);
  console.log('AI duels 0/1/unfinished', duels.join('/'), '| open field survivors', battles.join('/'));
}
