// The numbers the game is balanced by, a few names for them, and which wars have rules of their own.
import type { CastleRules, State } from './types.ts';

/** What `RULES` looks like. */
export type Rules = typeof RULES;

/** The numbers the game is balanced by. One object that everyone shares, and that tests change in place. */
export const RULES = {
  daySeconds: 45, // one lap of the clock at normal speed
  evening: 16, // from this hour to the new day it is night: a picture (render/ground/sky.ts), and bedtime for the Beekeeper (campaign/scripts/swarm.ts)
  battleTick: 0.5, // seconds between dice rolls
  startTroops: 12,
  startKit: { barracks: 1, castle: 0, wall: 6, strike: 0 },
  dailyWalls: 4, // everyone gets these each morning
  wallBundle: 12, // the "walls" card in the daily choice
  // Idle troops go to trouble within `help` of their post, `helpers` of them to each attacker. With no trouble about, they pull down rival walls
  // within `raze` of it, hitting once every `slack` ticks: an ordered attack is quicker.
  troop: {
    speed: 50,
    contact: 20,
    sight: 75,
    leash: 115,
    wade: 0.33, // the share of its speed that is left in the river
    turn: 1, // radians a second while fighting
    help: 270,
    helpers: 2,
    raze: 90,
    slack: 2,
  },
  // Extra dice, best one counts. A charge needs `run` units of clear running, anywhere on land, and lasts for a few clashes.
  // A flank is hitting someone who is facing elsewhere (cosine of the angle below `side`). It is what makes surrounding people, and waiting for them in a forest, worth it.
  charge: { run: 90, clashes: 1 },
  flank: { side: 0.2 },
  mostDice: 2, // a second reason for an extra die brings no third one: it wins ties instead
  // Crates that parachute onto contested ground. Seconds, except r (the ring to hold) and troop counts.
  supply: {
    on: true,
    first: 16,
    every: 22,
    fall: 8,
    open: 7,
    life: 45,
    r: 66,
    reinforce: [10, 24],
    turncoat: 8,
    rush: 14,
    rushSpeed: 1.5,
    rushRun: 0.5, // the share of a run-up that a charge needs in double time
    quick: 2, // how much faster a `quick` player opens one
  },
  // A wagon comes down like a crate, one for each of the other four kinds, but is too heavy to open. Whoever alone stands in its ring hitches up in `hitch`
  // seconds and walks it to their nearest base at `speed`, and gets `troops` there. Drive them off and it is yours to take home. A rival wall stops it
  // until those walking along have pulled it down. Left alone it stays `life` seconds.
  // Only in wars that began with `from` players or more.
  wagon: { on: true, from: 4, hitch: 3, speed: 18, troops: 20, life: 45 },
  strike: { r: 62, delay: 1.9, wall: 80, dies: 3 }, // an airstrike hits everyone in the ring, its owner too: roll this or less and die
  // The leader wears a crown once `lead` times as strong as the next player, until below `keep` times, from `from`
  // seconds on and with three or more sides left, or in a duel: a war of two from the start. Taking one of their buildings brings this many troops on the spot.
  crown: { on: true, lead: 1.25, keep: 1.1, from: 40, base: 30, barracks: 14, castle: 14 },
  // In a duel, the weaker player's buildings train faster by as much as the other is stronger, but `most` times
  // at most, so that the better player still wins. Not in the campaign.
  behind: { on: true, most: 1.15 },
  // Down to one base and under `under` of the strongest player: an extra die near that base, and its gate is
  // mended every morning. It lasts `days`, or until back to `until` of the strongest, which also earns another.
  stand: { on: true, under: 0.5, until: 0.7, aura: 170, days: 1 },
  // The endgame, once two sides are left and `from` days have passed, or after `late` days with any number, so that no
  // stand-off lasts: takeovers go `capture` times as fast, nobody is given walls, and every wall loses `wear` at dawn. A siege crate lands `first`
  // seconds in, then every dawn, announced `fall` seconds ahead: it takes `open` seconds in a ring of `r`, and brings `troops`
  // and, for `days`, siege power: walls break `raze` times as fast. Takeovers do not, so that whoever is attacked has time to come home. Anyone may concede.
  final: {
    on: true,
    from: 5,
    late: 8,
    capture: 2,
    wear: 40,
    first: 26,
    fall: 22.5,
    r: 90,
    open: 14,
    troops: 10,
    days: 1,
    raze: 4,
  },
  // What each field means is at `BuildingRules`. Nobody is trained while rivals are taking the building.
  base: { r: 32, spawnHours: 1.5, captureHours: 10, attackRadius: 92, houses: 30 },
  barracks: { r: 21, spawnHours: 2, captureHours: 6, attackRadius: 74, houses: 12 },
  castle: { r: 23, captureHours: 6, attackRadius: 74, aura: 150 } as CastleRules, // trains nobody and houses nobody, but may be asked
  wall: { length: 40, hp: 80, thick: 9, wear: 27 }, // hp: one point per attacker per tick. Loses `wear` at dawn, unless it rings a base
  mend: { clear: 24 }, // a player who `mends` gets broken walls back at dawn, except where a rival stands this close
  gate: { radius: 132, segments: 20 },
  // Slow to wade (troop.wade), and whoever is in it never rolls an extra die.
  river: { on: true, width: 64 },
  bridge: { on: true, half: 46, wide: 24 }, // dry ground over the river: half its length, half its width
  // Forest: rivals only see who is inside from `spot` away.
  wood: { on: true, spot: 48 },
  // Each contour is a step up: an extra die against anyone on a lower one. Climbing goes at `up` of the usual speed and coming
  // down at `down`, in full when heading straight for or from the top, not at all along the slope or on the level top.
  hill: { on: true, rings: [1, 0.7, 0.4], up: 0.65, down: 1.35 },
  // Lakes and the sea are too deep to enter: troops walk round. The rest of the country is chosen in `create`.
  water: { lakes: true, coast: true, margin: 26 }, // margin: how far from the shore a detour keeps
  neutrals: true, // unowned posts in the middle of the map
};

/** Seconds in an hour of the war, at normal speed. Worked out once, so a changed `RULES.daySeconds` does not change it. */
export const HOUR = RULES.daySeconds / 24;

/** What the days are called. A war begins on the first. */
export const DAYS = ['Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday', 'Sunday'];

/** Instead of a player's id, when it is no player's. */
export const NOBODY = -1;

/**
 * Is this a mission of the campaign with rules of its own: no endgame, no wagons among the crates, no wear on walls? A `real` one is played by
 * the rules of any other war.
 */
export const tale = (s: State): boolean => !!s.mission && !s.mission.real;
