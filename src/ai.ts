// Rival players. They only use the same commands a person has. This is all that the rest of the game, the tests and the tools see of them.
//
// Where things are, in ai/. Each file uses only what stands above it, and none go round in a circle:
//   types.ts            what a computer goes by, and what it knows
//   places.ts           distances, and what is nearest to a place
//   levels.ts, minds.ts    how the computer plays at each level, and how each character does
//   outlook.ts          what it knows when it gives orders, and who is free to take them
//   attacks.ts          setting out on an attack, and what becomes of it
//   targets.ts          what to attack, and with how many
//   crates.ts           going for crates and wagons
//   guards.ts           help for a building in trouble, and who stays behind
//   temper-buildings.ts, temper-orders.ts    what only some tempers build and order
//   tempers.ts          the ways to play that rivals in an ordinary war are dealt
//   brain.ts            one computer: its level, with its mind and its temper laid over it
//   morning-choice.ts, building.ts, airstrikes.ts    what it does with its tray
//   command.ts          the orders it gives its troops, the most urgent first
//   step.ts             when each computer thinks
export type * from './ai/types.ts';
export { LEVELS } from './ai/levels.ts';
export { MINDS } from './ai/minds.ts';
export { TEMPERS } from './ai/tempers.ts';
export { meet, step } from './ai/step.ts';
