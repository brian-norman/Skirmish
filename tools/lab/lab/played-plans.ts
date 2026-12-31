// What plans really did in their wars: whether each script does what its words say, and is a plan of its own.
import {
  gapsBetween,
  mean,
  type AverageDeeds,
  type Deeds,
  type TableRecord,
  type Trait,
} from '../metrics.ts';
import { TRAIT_NAMES, TRAITS, type Strategy } from '../strategies.ts';
import { indent, pad } from './words.ts';

/** A trait that shows a plan must be so many times the average, or below so many. */
const CLEARLY_MORE = 1.15;
const CLEARLY_LESS = 0.85;
/** Plans nearer to each other than this are played almost alike. */
const NEARLY_ALIKE = 0.45;

/** How each plan was played, averaged over its wars. */
export function averageDeeds(wars: TableRecord[]): AverageDeeds {
  const all: Record<string, Deeds[]> = {};
  for (const { seats, deeds } of wars) seats.forEach((id, i) => (all[id] ||= []).push(deeds[i]));
  const averageOf = (list: Deeds[], trait: Trait) =>
    mean(list.map((deeds) => deeds[trait]).filter((value) => value !== null)) || 0;
  return Object.fromEntries(
    Object.entries(all).map(([id, list]) => [
      id,
      Object.fromEntries(TRAIT_NAMES.map((trait) => [trait, averageOf(list, trait)])) as Record<
        Trait,
        number
      >,
    ]),
  );
}

/** What is wrong if a plan does not do what it should be known by, or ''. */
function doubtAbout({ id, shows }: Strategy, deeds: AverageDeeds) {
  if (!shows) return '';
  const shouldBeLess = shows.startsWith('-');
  const trait = shows.replace('-', '') as Trait; // which is what `shows` is without its minus
  const value = deeds[id][trait];
  const average = mean(Object.values(deeds).map((one) => one[trait]));
  const isShown = shouldBeLess
    ? !(value > average * CLEARLY_LESS)
    : !(value < average * CLEARLY_MORE || value === 0);
  if (isShown) return '';
  return `${id} should have ${shouldBeLess ? 'less' : 'more'} "${TRAITS[trait]}" than the others (${value.toFixed(2)}, average ${average.toFixed(2)}): so far its script hardly does what its words say`;
}

/** Everything that looks wrong with the scripts. */
function doubts(deeds: AverageDeeds, plans: Record<string, Strategy>) {
  const ids = Object.keys(deeds);
  const gap = gapsBetween(deeds);
  const alike = ids.flatMap((a, i) =>
    ids
      .slice(0, i)
      .filter((b) => gap(a, b) < NEARLY_ALIKE)
      .map(
        (b) =>
          `${b} and ${a} are played almost alike (${gap(a, b).toFixed(2)}): they may be one strategy, counted twice`,
      ),
  );
  return [...ids.map((id) => doubtAbout(plans[id], deeds)).filter(Boolean), ...alike];
}

/** The table of what everyone did, and what is wrong with it. `ids`: the plans in the order to show them in. */
export function deedsTable(wars: TableRecord[], plans: Record<string, Strategy>, ids: string[]): string {
  const deeds = averageDeeds(wars);
  const letterOf = (i: number) => String.fromCharCode('a'.charCodeAt(0) + i);
  const legend = TRAIT_NAMES.map((trait, i) => `${letterOf(i)}: ${TRAITS[trait]}`).join(', ');
  const cell = (value: number) => value.toFixed(value < 10 ? 2 : 0).padStart(6);
  return [
    `\nWHAT THEY DID (${legend})`,
    `${indent(14)}${TRAIT_NAMES.map((_, i) => letterOf(i).padStart(6)).join('')}`,
    ...ids
      .filter((id) => deeds[id])
      .map((id) => `  ${pad(id, 12)}${TRAIT_NAMES.map((trait) => cell(deeds[id][trait])).join('')}`),
    ...doubts(deeds, plans).map((doubt) => `  note: ${doubt}`),
  ].join('\n');
}
