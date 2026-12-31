// How differently two plans are played.
import { mean } from './averages.ts';
import type { Trait } from './records.ts';

/** What each plan did on average, by its id. */
export type AverageDeeds = Record<string, Record<Trait, number>>;

/**
 * Compares plans by what they did. The answer gives the usual gap between two of them over all traits, where 1 is the usual gap of a plan from
 * the average.
 */
export function gapsBetween(deeds: AverageDeeds): (a: string, b: string) => number {
  const ids = Object.keys(deeds);
  const traits = Object.keys(deeds[ids[0]]) as Trait[];
  /** For each plan how far each trait is from the average, in standard deviations. */
  const scores: Record<string, number[]> = Object.fromEntries(ids.map((id) => [id, []]));
  for (const trait of traits) {
    const values = ids.map((id) => deeds[id][trait]);
    const average = mean(values);
    const deviation = Math.sqrt(mean(values.map((value) => (value - average) ** 2))) || 1;
    ids.forEach((id, i) => scores[id].push((values[i] - average) / deviation));
  }
  return (a, b) => Math.sqrt(mean(scores[a].map((score, i) => (score - scores[b][i]) ** 2)));
}
