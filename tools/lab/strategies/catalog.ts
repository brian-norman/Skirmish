// The strategies there are, and the rules that none of them can be built on.
import type { Rules } from '../../../src/sim.ts';
import { ambusher, kingslayer, raider, rusher, vulture } from './plans/attacking.ts';
import { castler, warden } from './plans/building.ts';
import { aimless, turtle } from './plans/controls.ts';
import { allrounder, boomer, expander, finisher } from './plans/growing.ts';
import { bomber, carter, highwayman, scavenger } from './plans/supplies.ts';
import type { Strategy } from './types.ts';

/** Every strategy, with the controls last. */
export const CATALOG: Strategy[] = [
  allrounder,
  rusher,
  raider,
  expander,
  boomer,
  castler,
  bomber,
  scavenger,
  carter,
  highwayman,
  ambusher,
  kingslayer,
  vulture,
  warden,
  finisher,
  turtle,
  aimless,
];

/** Entries of RULES that nobody can build a plan on, and why. A new rule must be used by a strategy or stand here: test/unit/lab.test.ts insists. */
export const AMBIENT: Partial<Record<keyof Rules, string>> = {
  daySeconds: 'pace',
  evening: "a picture, and the campaign's bees",
  battleTick: 'pace',
  startTroops: 'the same for all',
  startKit: 'the same for all',
  dailyWalls: 'the same for all',
  wallBundle: 'size of a card',
  troop: 'how everyone moves and fights',
  mostDice: 'a limit',
  behind: 'happens to you',
  stand: 'happens to you',
  mend: 'campaign only',
  gate: 'everyone has one',
  river: 'part of the map',
  bridge: 'part of the map',
  water: 'part of the map',
};

/** Is there such a rule in this game, and is it switched on? */
function isOn(rules: Rules, name: keyof Rules) {
  const rule: unknown = rules[name];
  if (rule === undefined || rule === false) return false;
  return !(typeof rule === 'object' && rule !== null && 'on' in rule && rule.on === false);
}

/** Those that can be played under these rules, and any `more` that come with a rule tried by --mod. */
export const playable = (rules: Rules, more: Strategy[] = []) =>
  [...CATALOG, ...more].filter((strategy) => strategy.uses.every((name) => isOn(rules, name)));
