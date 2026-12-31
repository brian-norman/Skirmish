// A small practice map and twelve tactics to try on it, for whoever wants them: the first war (coach.ts) teaches how to play. Each step finishes when you have done it.
//
// Where things are, in tutorial/. Each file uses only what stands above it, and none go round in a circle:
//   types.ts            what a step is made of
//   places.ts           who is who, and where things are on the map, which `lay` decides
//   map.ts              the map as it is at the start
//   scene.ts            setting the scene for a step, and looking at how it goes
//   duel.ts             the slow duel that shows how dice work
//   steps.ts            the twelve steps
//   care.ts             keeping the lesson from coming to a dead end
export type * from './tutorial/types.ts';
export { care } from './tutorial/care.ts';
export { MEET, ROLL, SHOW, WAIT } from './tutorial/duel.ts';
export { build } from './tutorial/map.ts';
export { lay } from './tutorial/places.ts';
export { STEPS } from './tutorial/steps.ts';
