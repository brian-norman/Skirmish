// How long wars last on each kind of map.
import { median, type WarRecord } from '../metrics.ts';
import { pad } from './words.ts';

/** The whole report. */
export function lengthByShape(wars: WarRecord[]): string {
  const byShape: Record<string, WarRecord[]> = {};
  for (const war of wars) (byShape[war.place![0]] ||= []).push(war); // the lab makes no maps by hand
  const lines = Object.entries(byShape)
    .sort()
    .map(([shape, played]) => {
      const minutes = median(played.map((war) => war.minutes));
      const walk = median(played.map((war) => war.walk));
      const columns = [
        minutes.toFixed(1).padStart(5),
        walk.toFixed(0).padStart(6),
        String(played.length).padStart(5),
      ];
      return `  ${pad(shape, 12)}${columns.join('')}`;
    });
  return ['BY KIND OF MAP (median minutes, seconds between neighbours, wars)', ...lines].join('\n');
}
