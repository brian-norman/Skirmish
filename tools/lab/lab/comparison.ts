// The same maps under two sets of rules: what the change did to each measure.
import { bootstrap, measure, MEASURES, type Aim, type Range, type WarRecord } from '../metrics.ts';
import type { Measure } from '../metrics/measures.ts';
import { aimInWords, amount, change, indent, isClear, pad } from './words.ts';

/** Two sets of wars on the same maps, and what to call the rules of each. */
interface Compared {
  before: { name: string; wars: WarRecord[] };
  after: { name: string; wars: WarRecord[] };
}

/** How far a number is from its aim. */
const distanceTo = ([least, most]: Aim, value: number) => Math.max(least - value, value - most, 0);

/** What a change means. For a measure that should only stay inside its aim, it matters whether it came nearer. */
function wordFor({ goal }: Measure, aim: Aim, before: number, after: number, could: Range) {
  if (!isClear(could)) return 'same?  ';
  const nearer = Math.sign(distanceTo(aim, before) - distanceTo(aim, after));
  if (!goal && !nearer) return 'moved  ';
  const isGood = goal ? Math.sign(after - before) === goal : nearer > 0;
  return isGood ? 'BETTER ' : 'WORSE  ';
}

/** The whole report. */
export function comparison({ before, after }: Compared, level: string): string {
  const { players } = before.wars[0];
  const was = measure(before.wars);
  const is = measure(after.wars);
  const could = bootstrap([before.wars, after.wars], ([warsBefore, warsAfter]) => {
    const valuesBefore = measure(warsBefore, was.weights).values;
    const valuesAfter = measure(warsAfter, is.weights).values;
    return Object.fromEntries(
      Object.entries(valuesBefore).map(([id, value]) => [id, valuesAfter[id] - value]),
    );
  });
  const lines = [
    `\n${players} players, ${level}, the same ${before.wars.length} maps under both rules`,
    `  before: ${before.name}`,
    `  after:  ${after.name}`,
    `${indent(33)}before   after    change could be   aim`,
  ];
  let lastGroup = '';
  for (const one of MEASURES) {
    const { id, group, name, unit } = one;
    if (!(id in was.values)) continue;
    if (group !== lastGroup) lines.push(group.toUpperCase());
    lastGroup = group;
    const aim = one.aim(players);
    const [x, y] = [was.values[id], is.values[id]];
    const [least, most] = could[id];
    lines.push(
      ` ${wordFor(one, aim, x, y, could[id])}${pad(name, 25)}${pad(amount(x, unit), 9)}${pad(amount(y, unit), 9)}${pad(`${change(least, unit)} to ${change(most, unit)}`, 18)}${aimInWords(aim, unit)}`,
    );
  }
  lines.push(
    '  same?: the wars played cannot tell a change from luck. With this many measures, expect one false BETTER or WORSE in every two reports.',
  );
  return lines.join('\n');
}
