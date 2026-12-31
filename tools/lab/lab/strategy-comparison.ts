// The same strategies under two sets of rules, which may allow different ones.
import {
  BALANCE,
  leaningBootstrap,
  type Goal,
  type Range,
  type SettledField,
  type Values,
} from '../metrics.ts';
import { fieldOf, isCount, splitWars, type TableReport } from './strategy-report.ts';
import { amount, changeInDigits, indent, isClear, pad } from './words.ts';

/** What a change in a strategy's wins is called among the changes of the measures. */
const changeOf = (id: string) => `_${id}`;

/** What a strategy wins once people play what works, in percent, or null where there is none of that name. */
function percentWon({ ids, worth, players }: SettledField, id: string) {
  const i = ids.indexOf(id);
  return i < 0 ? null : (100 / players) * worth[i];
}

/** How much everything has changed: the measures, and the wins of strategies that both have, in percentage points. */
function changesBetween(before: SettledField, after: SettledField): Values {
  const measures = Object.entries(before.values).map(([id, value]) => [id, after.values[id] - value]);
  const strategies = before.ids.flatMap((id, i) => {
    const j = after.ids.indexOf(id);
    return j < 0 ? [] : [[changeOf(id), (100 / after.players) * (after.worth[j] - before.worth[i])]];
  });
  return Object.fromEntries([...measures, ...strategies]);
}

/** What a change means. */
function wordFor(could: Range, goal: Goal) {
  if (!isClear(could)) return 'same?  ';
  return (could[0] > 0 ? 1 : -1) === goal ? 'BETTER ' : 'WORSE  ';
}

/** The measures of the whole field, before and after. */
function balanceLines(before: SettledField, after: SettledField, could: Record<string, Range>) {
  return BALANCE.filter(({ id }) => id in before.values).map(({ id, name, unit, goal }) => {
    const show = ({ values, ids }: SettledField) => {
      const shown = id === 'viable' ? String(values[id]) : amount(values[id], unit);
      return shown + (isCount(id) ? ` of ${ids.length}` : '');
    };
    const changes = could[id].map((end) => changeInDigits(end, unit === 'x' ? 2 : 1)).join(' to ');
    return ` ${wordFor(could[id], goal)}${pad(name, 27)}${pad(show(before), 11)}${pad(show(after), 11)}${changes}`;
  });
}

/** A line for each strategy that either set of rules allows, the best first. */
function strategyLines(before: SettledField, after: SettledField, could: Record<string, Range>) {
  const orLast = (percent: number | null) => percent ?? -1;
  const inWords = (percent: number | null) => (percent === null ? 'none' : amount(percent, '%'));
  const ids = [...new Set([...after.ids, ...before.ids])].sort(
    (a, b) => orLast(percentWon(after, b)) - orLast(percentWon(after, a)),
  );
  return ids.map((id) => {
    const was = percentWon(before, id);
    const is = percentWon(after, id);
    const change = could[changeOf(id)];
    let news = was === null ? 'NEW' : 'GONE';
    if (change) {
      news = `${isClear(change) ? 'moved ' : 'same? '} ${change.map((end) => changeInDigits(end)).join(' to ')}`;
    }
    return `  ${pad(id, 14)}${pad(inWords(was), 8)}→ ${pad(inWords(is), 8)}${news}`;
  });
}

/** The whole report. */
export function strategyComparison(before: TableReport, after: TableReport): string {
  const { players, level } = after;
  const lists = [splitWars(before).real, splitWars(after).real];
  const was = fieldOf(before, lists[0]);
  const is = fieldOf(after, lists[1]);
  const could = leaningBootstrap(
    lists,
    ([warsBefore, warsAfter]) => changesBetween(fieldOf(before, warsBefore), fieldOf(after, warsAfter)),
    changesBetween(was, is),
    { usesSquares: false },
  );
  const [weak, strong] = is.band.map((times) => amount((100 * times) / players, '%'));
  return [
    `\nstrategies, ${players} players, ${level}, ${before.wars.length} and ${after.wars.length} wars`,
    `  before: ${before.rules}`,
    `  after:  ${after.rules}`,
    `${indent(35)}before     after      change could be`,
    ...balanceLines(was, is, could),
    `\n${indent(16)}wins once people play what works (viable: ${weak} to ${strong})`,
    ...strategyLines(was, is, could),
  ].join('\n');
}
