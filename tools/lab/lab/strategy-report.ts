// Which strategies are worth playing: the report on wars between plans under one set of rules.
import {
  BALANCE,
  leaningBootstrap,
  rangeOfWins,
  settleField,
  type Aim,
  type Range,
  type SettledField,
  type TableRecord,
  type Unit,
} from '../metrics.ts';
import type { Strategy } from '../strategies.ts';
import { deedsTable } from './played-plans.ts';
import { realOnes, type Table } from './tables.ts';
import { aimInWords, amount, indent, pad, range, verdict } from './words.ts';

/** Wars at tables, and what they were played with. */
export interface TableReport {
  players: number;
  level: string;
  /** What to call the rules. */
  rules: string;
  /** All plans for so many players, controls too. */
  strategies: Strategy[];
  tables: Table[];
  /** The wars at these tables, in the same order. */
  wars: TableRecord[];
}

/** So many foes that a plan clearly loses to are named. */
const MOST_FOES = 4;

/** The wars of strategies only, and those with a control. */
export const splitWars = ({ wars, tables }: TableReport) => ({
  real: wars.filter((_, i) => !tables[i].isControl),
  controls: wars.filter((_, i) => tables[i].isControl),
});

/** What strategies win, from these wars. */
export const fieldOf = ({ strategies }: TableReport, wars: TableRecord[]) =>
  settleField(
    wars,
    realOnes(strategies).map(({ id }) => id),
  );

/** Counts strategies, so it is shown with the number of them all. */
export const isCount = (id: string) => id === 'viable' || id === 'real';

/** No number of strategies is outside what there is, nor can the best win less than an even share. */
function possible(id: string, value: number, strategies: number) {
  if (isCount(id)) return Math.min(strategies, Math.max(1, value));
  return Math.max(id === 'top' ? 1 : 0, value);
}

/** The measures of the whole field. */
function balanceLines(report: TableReport, field: SettledField, wars: TableRecord[]) {
  const count = field.ids.length;
  const could = leaningBootstrap([wars], ([drawn]) => fieldOf(report, drawn).values, field.values);
  return BALANCE.filter(({ id }) => id in field.values).map(({ id, name, unit, aim }) => {
    const value = field.values[id];
    const show = (shown: number, withUnit: Unit = unit) =>
      id === 'viable' ? String(Math.round(shown)) : amount(shown, withUnit);
    const [least, most] = could[id].map((end) => possible(id, end, count));
    const wanted = aim(report.players, count);
    const now = show(value) + (isCount(id) ? ` of ${count}` : '');
    return ` ${verdict(value, [least, most], wanted)}${pad(name, 26)}${pad(now, 11)}${pad(`${show(least, '')}–${show(most)}`, 14)}${aimInWords(wanted, unit)}`;
  });
}

/** Whom a strategy clearly loses to in duels, the worst first. */
function foesOf(field: SettledField, i: number) {
  const foes = field.ids
    .map((id, j) => ({ id, lost: field.beat[j][i], duels: field.met[j][i] }))
    .filter(({ lost, duels }) => duels && rangeOfWins(lost, duels)[0] > 50)
    .sort((a, b) => b.lost / b.duels - a.lost / a.duels)
    .map(({ id, lost, duels }) => `${id} ${Math.round((100 * lost) / duels)}%`);
  return foes.slice(0, MOST_FOES).join(', ') || '-';
}

/** A line for each strategy, in this order. */
function strategyLines(field: SettledField, order: number[]) {
  const { players, ids, share, sat, won, popularity, worth, worthAgainstOthers, band } = field;
  const percent = (times: number) => (100 * times) / players;
  const [weak, strong] = band.map(percent);
  const wordFor = (i: number) => {
    if (percent(worth[i]) < weak) return 'WEAK  ';
    return percent(worthAgainstOthers[i]) > strong ? 'STRONG' : '      ';
  };
  return [
    `\n${indent(18)}wins against     could be   once people     so picked   ${players === 2 ? 'clearly loses to' : ''}`,
    `${indent(18)}everyone alike              play what works by          (viable: ${amount(weak, '%')} or more there, too strong: over ${amount(strong, '%')} against the others; even: ${amount(100 / players, '%')})`,
    ...order.map((i) => {
      const could = sat[i] ? range(rangeOfWins(won[i], sat[i]), '%') : '-';
      return ` ${wordFor(i)} ${pad(ids[i], 13)}${pad(amount(percent(share[i]), '%'), 13)}${pad(could, 11)}${pad(amount(percent(worth[i]), '%'), 16)}${pad(amount(100 * popularity[i], '%'), 12)}${players === 2 ? foesOf(field, i) : ''}`;
    }),
  ];
}

/** A line for each control that played. */
function controlLines({ players, strategies }: TableReport, wars: TableRecord[]) {
  return strategies.flatMap(({ id, meant }) => {
    if (!meant) return [];
    const played = wars.filter(({ winner, seats }) => winner !== null && seats.includes(id));
    if (!played.length) return [];
    const won = played.filter(({ winner, seats }) => seats[winner!] === id).length; // they are decided
    const aim = meant.map((times) => (100 * times) / players) as Aim;
    // As a share of an even one, and that as a percentage of the wars at the table.
    const percent = (100 * ((players * won) / played.length)) / players;
    const could: Range = rangeOfWins(won, played.length);
    return [
      ` ${verdict(percent, could, aim)} ${pad(id, 13)}${pad(amount((100 * won) / played.length, '%'), 13)}${pad(range(could, '%'), 11)}a control, should win ${aimInWords(aim, '%')}`,
    ];
  });
}

/** Who beats whom in duels: a table with everyone on both sides. */
function duelTable({ ids, beat, met }: SettledField, order: number[]) {
  const cell = (i: number, j: number) =>
    i === j || !met[i][j] ? '·' : String(Math.round((100 * beat[i][j]) / met[i][j]));
  return [
    '\nWHO BEATS WHOM (% of duels the one on the left won)',
    `${indent(14)}${order.map((i) => ids[i].slice(0, 5).padStart(6)).join('')}`,
    ...order.map((i) => `  ${pad(ids[i], 12)}${order.map((j) => cell(i, j).padStart(6)).join('')}`),
  ];
}

/** The whole report. */
export function strategyReport(report: TableReport): string {
  const { players, level, rules, strategies, wars } = report;
  const { real, controls } = splitWars(report);
  const field = fieldOf(report, real);
  const order = [...field.ids.keys()].sort((a, b) => field.worth[b] - field.worth[a]);
  const plans = Object.fromEntries(strategies.map((strategy) => [strategy.id, strategy]));
  return [
    `\nstrategies, ${players} players, ${level}, ${wars.length} wars, ${rules}`,
    `${indent(33)}now      could be      aim`,
    ...balanceLines(report, field, real),
    ...strategyLines(field, order),
    ...controlLines(report, controls),
    ...(players === 2 ? duelTable(field, order) : []),
    deedsTable(
      real,
      plans,
      order.map((i) => field.ids[i]),
    ),
  ].join('\n');
}
