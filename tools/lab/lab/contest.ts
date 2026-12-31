// Which ways of playing win, in the suites that pit them against each other (suites.ts).
import { rangeOfWins, type Aim, type WarRecord } from '../metrics.ts';
import { fairShares, type SuiteName } from './suites.ts';
import { amount, indent, pad, range, verdict } from './words.ts';

/** The whole report. `rules`: what to call them. */
export function contest(wars: WarRecord[], suite: SuiteName, level: string, rules: string): string {
  const { players } = wars[0];
  const decided = wars.filter((war) => war.winner !== null);
  const lines = [
    `\n${suite}, ${players} players, ${level}, ${wars.length} wars, ${rules}${indent(6)}wins   could be     aim (an even share is ${(100 / players).toFixed(0)}%)`,
  ];
  for (const [way, share] of Object.entries(fairShares(suite, players))) {
    const won = decided.filter(({ seats, winner }) => seats?.[winner!] === way).length; // they are decided
    const percent = (100 * won) / decided.length;
    const could = rangeOfWins(won, decided.length);
    const aim = share.map((times) => (times * 100) / players) as Aim;
    lines.push(
      ` ${verdict(percent, could, aim)}${pad(way, 24)}${pad(amount(percent, '%'), 7)}${pad(range(could, '%'), 13)}${range(aim, '%')}`,
    );
  }
  return lines.join('\n');
}
