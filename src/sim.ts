// The simulation of a war. No page, no drawing: state in, state out. This is all that the rest of the game, the tests and the tools
// see of it. Everything a player can do, a person, a computer or somebody online, goes through `order`, `place`, `placeWall`,
// `choose` and `apply`, and `step` moves the war on.
//
// Where things are, in sim/. Each file uses only what stands above it or in its own folder, and none go round in a circle:
//   types.ts            what a war is made of
//   rules.ts            the numbers it is balanced by
//   exact-math.ts, chance.ts, geometry.ts    sums that come out alike in every browser
//   events.ts, players.ts    telling what happened, and who is on whose side
//   cache.ts            what is worked out once about a state, and kept beside it
//   ground/             the lie of the land: forests and hills, the river, deep water and the ways round it
//   troop-grid.ts, wall-grid.ts    finding quickly which troops and walls are near
//   things.ts, placement.ts, walls.ts    putting things on the map, where they may go, and how walls wear and are mended
//   world/              making a new country
//   phases/             what happens in a step, one file for each part of it
//   step.ts             one step, which calls the phases in their order
//   commands.ts         what players can do
//   saving.ts           wars from older versions, and the fingerprint by which players notice that they have drifted apart
export type * from './sim/types.ts';
export type { Rules } from './sim/rules.ts';
export { RULES, HOUR, DAYS, NOBODY, tale } from './sim/rules.ts';
export { sin, cos, atan2 } from './sim/exact-math.ts';
export { rnd } from './sim/chance.ts';
export { segDist, nearestPointOn, cross, inside } from './sim/geometry.ts';
export { ally, housing, troopCount, strength } from './sim/players.ts';
export { WOOD, height, hidden } from './sim/ground/hills-and-woods.ts';
export { riverDist, onBridge, inWater } from './sim/ground/river.ts';
export { shoreDist, deep, dryWay, ashore } from './sim/ground/deep-water.ts';
export { quickest } from './sim/ground/ways.ts';
export { addStruct, addWall, addTroop } from './sim/things.ts';
export { blockedAt, wallBlockedAt, offMap, structAt } from './sim/placement.ts';
export { rings, mendGate } from './sim/walls.ts';
export { blank } from './sim/world/blank.ts';
export { SHAPES, CLIMATES, country } from './sim/world/countries.ts';
export { create } from './sim/world/create.ts';
export { ringOf } from './sim/phases/crates.ts';
export { whither } from './sim/phases/wagons.ts';
export { sieging } from './sim/phases/siege.ts';
export { charging } from './sim/phases/battle.ts';
export { step } from './sim/step.ts';
export { place, placeWall, order, choose, apply, pack, unpack } from './sim/commands.ts';
export { mark, fit } from './sim/saving.ts';
