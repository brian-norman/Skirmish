// Everyone's chance of winning at any moment, learnt from how these very wars ended: chance ~ exp(sum of weight * feature).
// The features are logarithms, so it only matters how the players compare, not how many troops there are in all.
import type { OutlinedWar } from './records.ts';

/** What counts of what a player has: their troops, the buildings that train more, and their castles. */
type Features = [troops: number, training: number, castles: number];
/** How much each feature counts. */
export type Weights = Features;

const FEATURES = [0, 1, 2] as const;
/** What the weights are drawn towards, weakly, so that a few wars cannot give wild answers. */
const EXPECTED: Weights = [1, 1, 0];
/** Only every other sample is learnt from, as neighbours are nearly alike. */
const LEARN_FROM_EVERY = 2;
/** What a war counts for, against the pull towards `EXPECTED`. */
const WAR_COUNTS = 4;
const MOST_ROUNDS = 12;
const LONGEST_STRIDE = 2;
const CLOSE_ENOUGH = 1e-4;

/** The features of each player in each sample, null for those who are out. They are asked for again and again. */
const known = new WeakMap<OutlinedWar, (Features | null)[][]>();

/** What the chances are worked out from, for every moment and player of a war. */
function featuresOf(war: OutlinedWar) {
  const before = known.get(war);
  if (before) return before;
  const features = war.samples.map((sample) =>
    sample.map(([troops, bases, barracks, castles]): Features | null =>
      bases ? [Math.log(troops + 4), Math.log(2 * bases + barracks), Math.log(1 + castles)] : null,
    ),
  );
  known.set(war, features);
  return features;
}

/** The chance of each player at one moment. */
function chancesAt(moment: (Features | null)[], weights: Weights) {
  let total = 0;
  const strengths = moment.map((features) => {
    if (!features) return 0;
    const strength = Math.exp(features[0] * weights[0] + features[1] * weights[1] + features[2] * weights[2]);
    total += strength;
    return strength;
  });
  return strengths.map((strength) => strength / total);
}

/** The chances of all players, first at the start, when they are equal, and then in every sample. */
export const winChances = (war: OutlinedWar, weights: Weights): number[][] => [
  Array<number>(war.players).fill(1 / war.players),
  ...featuresOf(war).map((moment) => chancesAt(moment, weights)),
];

/** The slope and the curvature of the likelihood. */
type Slope = Features;
type Curvature = [Features, Features, Features];

/** Adds what one moment says, in a war that `winner` won. */
function learnFrom(
  moment: (Features | null)[],
  winner: number,
  weights: Weights,
  counts: number,
  slope: Slope,
  curvature: Curvature,
) {
  const chances = chancesAt(moment, weights);
  const ofWinner = moment[winner];
  if (!ofWinner) return;
  const average: Features = [0, 0, 0];
  moment.forEach((features, i) => {
    if (features) for (const a of FEATURES) average[a] += chances[i] * features[a];
  });
  for (const a of FEATURES) {
    slope[a] += counts * (ofWinner[a] - average[a]);
    for (const b of FEATURES) {
      let covariance = 0;
      moment.forEach((features, i) => {
        if (features) covariance += chances[i] * (features[a] - average[a]) * (features[b] - average[b]);
      });
      curvature[a][b] += counts * covariance;
    }
  }
}

/** Learns the weights from some wars, by Newton's method on the likelihood. `start`: where to begin, which can save rounds. */
export function learnWeights(wars: OutlinedWar[], start: Weights = EXPECTED): Weights {
  let weights = start;
  for (let round = 0; round < MOST_ROUNDS; round++) {
    const slope = weights.map((weight, a) => -(weight - EXPECTED[a])) as Slope;
    const curvature: Curvature = [
      [1, 0, 0],
      [0, 1, 0],
      [0, 0, 1],
    ];
    for (const war of wars) {
      if (war.winner === null) continue;
      const moments = featuresOf(war);
      // A long war counts no more than a short one.
      const counts = LEARN_FROM_EVERY * (1 / Math.max(1, moments.length)) * WAR_COUNTS;
      for (let i = 1; i < moments.length; i += LEARN_FROM_EVERY) {
        learnFrom(moments[i], war.winner, weights, counts, slope, curvature);
      }
    }
    const stride = solve(curvature, slope);
    const longest = Math.max(...stride.map(Math.abs));
    const shortened = longest > LONGEST_STRIDE ? LONGEST_STRIDE / longest : 1;
    weights = weights.map((weight, a) => weight + stride[a] * shortened) as Weights;
    if (longest < CLOSE_ENOUGH) break;
  }
  return weights;
}

/** The x for which `matrix` times x is `target`, by Gauss and Jordan. */
function solve(matrix: number[][], target: number[]) {
  const size = target.length;
  const rows = matrix.map((row, i) => [...row, target[i]]);
  for (let i = 0; i < size; i++) {
    let pivot = i;
    for (let j = i + 1; j < size; j++) if (Math.abs(rows[j][i]) > Math.abs(rows[pivot][i])) pivot = j;
    [rows[i], rows[pivot]] = [rows[pivot], rows[i]];
    for (let j = 0; j < size; j++) {
      if (j === i) continue;
      const times = rows[j][i] / rows[i][i];
      for (let k = i; k <= size; k++) rows[j][k] -= times * rows[i][k];
    }
  }
  return rows.map((row, i) => row[size] / row[i]);
}

/** What was said of chances of about one size, and how often they came true, in percent. */
export type KeptPromise = [said: number, cameTrue: number];

/** Which of the three sizes a chance has: small, middling or large. */
function sizeOf(chance: number) {
  if (chance < 0.3) return 0;
  return chance < 0.7 ? 1 : 2;
}

/** Can the chances be trusted? Learns them from four fifths of the wars and tests them on the rest. Null for a size that never came up. */
export function testPromises(wars: OutlinedWar[]): (KeptPromise | null)[] {
  const FOLDS = 5;
  const sizes = [0, 1, 2].map(() => ({ weight: 0, said: 0, cameTrue: 0 }));
  for (let fold = 0; fold < FOLDS; fold++) {
    const weights = learnWeights(wars.filter((_, i) => i % FOLDS !== fold));
    wars.forEach((war, i) => {
      if (i % FOLDS !== fold || war.winner === null) return;
      const weight = 1 / war.samples.length;
      // Not the start, which nobody had to learn.
      for (const chances of winChances(war, weights).slice(1)) {
        chances.forEach((chance, player) => {
          if (!chance) return;
          const size = sizes[sizeOf(chance)];
          size.weight += weight;
          size.said += weight * chance;
          if (player === war.winner) size.cameTrue += weight;
        });
      }
    });
  }
  return sizes.map(({ weight, said, cameTrue }) =>
    weight ? [(100 * said) / weight, (100 * cameTrue) / weight] : null,
  );
}
