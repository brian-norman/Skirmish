// How the computer plays at each level.
import type { Level, LevelName } from './types.ts';

// What each setting means is in ai/types.ts: `LevelSettings`, `Mind` and `Temper`.
/** What `LevelSettings.alarm` is for whoever does not say, as in an ordinary war at the level normal. */
export const USUAL_ALARM = 1.4;
/** The same for `LevelSettings.reach`. */
export const USUAL_REACH = 900;

// No flanks, no retreats, one attack at a time, and no temper.
const WITHOUT_TRICKS = {
  wing: 0,
  flee: 0,
  fronts: 1,
  grudge: 1,
  tally: false,
  alarm: USUAL_ALARM,
  reach: USUAL_REACH,
  temper: false,
};

// The campaign sets its difficulty with `push`, against rivals this sharp. `posts` is there to take away the limit that the level has.
const CAMPAIGN_FOES = { think: 2.6, nerve: 1.5, guard: 7, firstRaid: 0.6, share: 0.75, posts: undefined };

// How the computer plays at each level. One object that everyone shares, and that the instruments change in place.
export const LEVELS: Record<LevelName, Level> & Record<string, Level> = {
  easy: {
    think: 6,
    nerve: 3,
    guard: 14,
    firstRaid: 2.5,
    share: 0,
    posts: 3,
    loot: 0.3,
    aim: 0.25,
    crowd: 14,
    ...WITHOUT_TRICKS,
    grudge: 1.3,
    temper: true,
    mission: WITHOUT_TRICKS,
  }, // cautious, and never builds much
  normal: {
    think: 3.6,
    nerve: 1.8,
    guard: 9,
    firstRaid: 1,
    share: 0.6,
    posts: 3,
    loot: 0.8,
    aim: 0.5,
    crowd: 9,
    lurk: 0.12,
    wing: 0,
    flee: 2.2,
    fronts: 1,
    grudge: 1.5,
    temper: true,
    mission: { ...WITHOUT_TRICKS, ...CAMPAIGN_FOES },
    real: CAMPAIGN_FOES,
  }, // halfway between the other two, for a person
  hard: {
    think: 1.2,
    nerve: 1.2,
    guard: 4,
    firstRaid: 0,
    share: 0.75,
    loot: 1,
    aim: 0.9,
    crowd: 8,
    lurk: 0.15,
    keep: 3,
    fort: true,
    want: { barracks: 3, castle: 0, wall: 0, strike: 0 },
    wing: 0.4,
    flee: 1.6,
    fronts: 2,
    mass: 0,
    tally: true,
    alarm: 1.2,
    reach: 450,
    grudge: 1.3,
    temper: true,
    mission: { ...WITHOUT_TRICKS, keep: 0, fort: false },
  },
};
