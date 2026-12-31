// A close look at a few plans in duels, while writing them, without playing the rest (--only).
import type { TableRecord } from '../metrics.ts';
import { TRAIT_NAMES, TRAITS } from '../strategies.ts';
import { averageDeeds } from './played-plans.ts';

/** How one plan did, or '' if it was in none of these wars. `rules`: what to call them. */
export function closeLook(id: string, wars: TableRecord[], rules: string): string {
  const played = wars.filter(({ seats }) => seats.includes(id));
  if (!played.length) return '';
  const isWon = ({ winner, seats }: TableRecord) => winner !== null && seats[winner] === id;
  const percentWon = (some: TableRecord[]) => (100 * some.filter(isWon).length) / some.length;

  const byOpponent = new Map<string, TableRecord[]>();
  for (const war of played) {
    const opponent = war.seats.find((seat) => seat !== id)!; // nobody meets themselves
    byOpponent.set(opponent, [...(byOpponent.get(opponent) ?? []), war]);
  }
  const opponents = [...byOpponent]
    .map(([opponent, some]) => ({ opponent, percent: percentWon(some) }))
    .sort((a, b) => b.percent - a.percent)
    .map(({ opponent, percent }) => `${opponent} ${Math.round(percent)}%`);
  const deeds = averageDeeds(played)[id];
  return [
    `\n${id}, ${rules}: wins ${Math.round(percentWon(played))}% of ${played.length} duels`,
    `  ${opponents.join(', ')}`,
    `  ${TRAIT_NAMES.map((trait) => `${TRAITS[trait]} ${deeds[trait].toFixed(1)}`).join(', ')}`,
  ].join('\n');
}
