// The first war: a real one, on a small hand-made map against one easy rival, with somebody looking over your shoulder. Five prompts
// (BASICS) teach picking up, sending, taking and building while the rival sleeps. After that it is a war like any other, and a prompt
// (CUES) comes up only when there is something to use it on, once each. Everything it remembers is in s.coach, as plain data, so that it is saved with the war.
//
// Where things are, in coach/. Each file uses only what stands above it, and none go round in a circle:
//   types.ts            what a card is made of
//   finding.ts          who is who, and how to find things on the map
//   basics.ts           the five basics
//   map.ts              the map
//   chances.ts          what there is to do or to beware of, for the cues
//   cues.ts             the prompts of the war itself
//   progress.ts         which card is up, and how far the learner has come
//   visits.ts           the rival's part
//   slips.ts            what to say when something goes wrong
export type * from './coach/types.ts';
export { BASICS } from './coach/basics.ts';
export { CUES } from './coach/cues.ts';
export { build } from './coach/map.ts';
export { learning, next, pace, screen, skip } from './coach/progress.ts';
export { slip } from './coach/slips.ts';
export { step } from './coach/visits.ts';
