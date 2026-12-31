// The scorecard: how some wars measure up to their aims.
import {
  bootstrap,
  chanceOfSpread,
  mean,
  measure,
  MEASURES,
  testPromises,
  type Story,
  type WarRecord,
} from '../metrics.ts';
import { aimInWords, amount, indent, pad, range, verdict } from './words.ts';

/** Days that have a column. */
const MOST_DAYS = 10;
/** A day has one if so many wars got that far, and at least this share of them all. */
const FEWEST_WARS = 4;
const FEWEST_SHARE = 1 / 6;

/** What happened on one day, on average over the wars that got that far. */
interface Day {
  /** In percent. */
  biggestSwing: number;
  deaths: number;
  buildingsTaken: number;
  wars: number;
}

/** Are wins spread between the seats as evenly as luck would do it? */
function seatsLine(wars: WarRecord[]) {
  const wins = Array<number>(wars[0].players).fill(0);
  for (const { winner } of wars) if (winner !== null) wins[winner]++;
  const chance = chanceOfSpread(wins);
  let word = 'ok    ';
  if (chance < 0.01) word = 'MISS  ';
  else if (chance < 0.05) word = 'ok?   ';
  return ` ${word}${pad('Seats', 24)}wins by seat ${wins.join(' ')}: luck alone is this uneven ${Math.round(chance * 100)}% of the time (aim: over 1%)`;
}

/** The days that enough wars reached. */
function daysOf(wars: WarRecord[], stories: Story[]): Day[] {
  return Array.from({ length: MOST_DAYS }, (_, day) => {
    const reached = wars.filter((_war, i) => stories[i].swings[day] !== undefined);
    const swings = stories.map((story) => story.swings[day]).filter((swing) => swing !== undefined);
    return {
      biggestSwing: 100 * mean(swings),
      deaths: mean(reached.map((war) => war.days[day]?.[0] || 0)),
      buildingsTaken: mean(reached.map((war) => war.days[day]?.[1] || 0)),
      wars: reached.length,
    };
  }).filter((day) => day.wars >= Math.max(FEWEST_WARS, wars.length * FEWEST_SHARE));
}

/** The table that tells how wars go from day to day. */
function dayByDay(wars: WarRecord[], stories: Story[]) {
  const days = daysOf(wars, stories);
  const row = (name: string, valueOf: (day: Day) => number, digits = 0) =>
    `  ${pad(name, 29)}${days.map((day) => valueOf(day).toFixed(digits).padStart(5)).join('')}`;
  return [
    `DAY BY DAY${indent(21)}${days.map((_, i) => String(i + 1).padStart(5)).join('')}`,
    row('biggest swing in win chance', (day) => day.biggestSwing),
    row('troops lost', (day) => day.deaths),
    row('buildings taken off rivals', (day) => day.buildingsTaken, 1),
    row('wars that got this far', (day) => day.wars),
  ];
}

/** What became of crates, and whether the win chances can be trusted. */
function lastLine(wars: WarRecord[]) {
  const dropped = mean(wars.map((war) => war.crates.dropped));
  const opened = mean(wars.map((war) => war.crates.opened));
  const foughtOver = mean(wars.map((war) => war.crates.foughtOver));
  const promises = testPromises(wars).map((promise) =>
    promise ? promise.map((percent) => `${percent.toFixed(0)}%`).join(' → ') : '-',
  );
  return `  crates ${dropped.toFixed(0)} a war, ${((100 * foughtOver) / dropped).toFixed(0)}% fought over, ${((100 * opened) / dropped).toFixed(0)}% opened | win chances, said → came true: ${promises.join(', ')}`;
}

/** The whole report on some wars with the same number of players. */
export function scorecard(wars: WarRecord[], level: string): string {
  const { players } = wars[0];
  const { values, stories, weights } = measure(wars);
  const could = bootstrap([wars], ([drawn]) => measure(drawn, weights).values);
  const lines = [`\n${players} players, ${level}, ${wars.length} wars${indent(12)}now    could be       aim`];
  let lastGroup = '';
  for (const { id, group, name, unit, aim } of MEASURES) {
    if (!(id in values)) continue;
    if (group !== lastGroup) lines.push(group.toUpperCase());
    lastGroup = group;
    lines.push(
      ` ${verdict(values[id], could[id], aim(players))}${pad(name, 24)}${pad(amount(values[id], unit), 9)}${pad(range(could[id], unit), 13)}${aimInWords(aim(players), unit)}`,
    );
  }
  return [...lines, seatsLine(wars), ...dayByDay(wars, stories), lastLine(wars)].join('\n');
}
