// The catalog of strategies: plans people are likely to follow, each as a script a computer can play. `lab.ts --suite strategies` plays them
// against each other and counts how many are worth playing. .claude/rules/measuring.md says how to read it.
//
// Where things are, in strategies/. Each file uses only what stands above it:
//   types.ts            what a strategy is made of
//   kit.ts              what a plan can see and do
//   plans/              the plans, by what they are built on: attacking, growing, building, supplies, and the controls
//   catalog.ts          all of them in their order, and the rules that no plan can use
//   watcher.ts          what somebody really did, seen from outside
export type { Memory, Strategy } from './strategies/types.ts';
export { Kit, type Spot } from './strategies/kit.ts';
export { AMBIENT, CATALOG, playable } from './strategies/catalog.ts';
export { TRAITS, TRAIT_NAMES, Watcher } from './strategies/watcher.ts';
