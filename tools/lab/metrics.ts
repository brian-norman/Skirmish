// What "short, dramatic and fair" means, as numbers. How to decide with them is in .claude/rules/measuring.md.
// Everything here works on the plain records lab.ts keeps of each war, so a definition can change without playing again.
//
// Where things are, in metrics/. Each file uses only what stands above it:
//   records.ts          what is kept of a war
//   averages.ts         sums over lists of numbers
//   certainty.ts        how sure a number is that comes from a few wars
//   win-chances.ts      everyone's chance of winning at any moment, learnt from how the wars ended
//   story.ts            the story of one war: its favourites, turns and comebacks
//   measures.ts         the measures of the scorecard, what each means and what it should be
//   settled-field.ts    strategies against each other, once everybody plays what wins
//   apart.ts            how differently two strategies are played
export type * from './metrics/records.ts';
export { DAY, STEP } from './metrics/records.ts';
export { mean, median, quantile } from './metrics/averages.ts';
export {
  bootstrap,
  chanceOfSpread,
  leaningBootstrap,
  rangeOfWins,
  type Range,
  type Ranges,
  type Values,
} from './metrics/certainty.ts';
export { learnWeights, testPromises, winChances, type Weights } from './metrics/win-chances.ts';
export { SURE, tellStory, type Story } from './metrics/story.ts';
export {
  gapAtTable,
  measure,
  MEASURES,
  TELLING_TRAITS,
  twist,
  USUAL,
  type Aim,
  type Goal,
  type Unit,
} from './metrics/measures.ts';
export { BALANCE, settleField, viableBand, type SettledField } from './metrics/settled-field.ts';
export { gapsBetween, type AverageDeeds } from './metrics/apart.ts';
