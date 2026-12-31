// The high ground: hold the hilltop before the Mason has a tower on it.
import * as Sim from '../../sim.ts';
import type { MissionWar, PlayerId, Point } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { troopsNear } from '../holdings.ts';
import { HILLTOP, layHilltop } from '../maps/hilltop.ts';
import { wallArc, addBarracks, addBase, addCrowd, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { dropCrate } from '../scripts/crates.ts';
import { raid } from '../scripts/marches.ts';
import { raiseWall } from '../scripts/mason.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speak, speakOnce } from '../speech.ts';
import { DAY, hourOf } from '../time.ts';
import type { March, MissionDefinition } from '../types.ts';

/** It is won once the player has held the top for this many days. */
const DAYS_TO_HOLD = 4;
/** It is lost once the Mason has: then the tower stands. */
const DAYS_TO_BUILD = 3;
/** The ground to hold is this far round the top, in map units. */
const TOP_RADIUS = 92;
/** How far along the tower looks before the Mason has held the top at all: a share. */
const TOWER_AT_FIRST = 0.25;

/** The Mason's wall round the west of the top, the side that faces the player. */
const SUMMIT_WALL = wallArc(...HILLTOP, 128, 115, 245);
/** How many pieces of it are still to be put up when the mission starts. */
const PIECES_MISSING = 2;

const PLAYER_BASE: Point = [240, 640];
const MASON_BASE: Point = [1370, 440];
/** A grey barracks each side of the player's way up. */
const NORTH_BARRACKS: Point = [440, 280];
const SOUTH_BARRACKS: Point = [520, 890];
const MASON_BARRACKS: Point[] = [
  [1130, 230],
  [1160, 800],
];
/** Where the Mason's marches gather, below the top. */
const MARCH_MEETS: Point = [1150, 540];

/** The day and the hour after which one crate falls, and where. */
const CRATE_DAY = 3;
const CRATE_HOUR = 4;
const CRATE_SPOT: Point = [640, 830];

export const hillMission: MissionDefinition<'hill'> = {
  id: 'hill',
  push: 1.2,
  from: 'duchess',
  foe: 'mason',
  name: 'The high ground',
  task: `Hold the hilltop for ${DAYS_TO_HOLD} days`,
  piece: 'tower',
  look: (s, thing) => thing.o === FOE && thing.x === HILLTOP[0] && thing.y === HILLTOP[1] && 'tower',
  site: (s) => ({
    at: HILLTOP,
    o: FOE,
    k: TOWER_AT_FIRST + ((1 - TOWER_AT_FIRST) * s.mission.built) / DAYS_TO_BUILD,
  }),
  quote:
    'The Mason built my palace, dear, and now a tower to peer over my wall. I should hate us to be watched at tea.',
  how: `Their wall only faces you, so walk round it. If they get ${DAYS_TO_BUILD} clear days up there, the tower stands.`,
  tip: 'Gather to one side of the wall first. Then climb together, not in dribs and drabs.',
  build(color, seed, push) {
    const s = blankMission(hillMission, 1600, 1100, color, seed, push);
    layHilltop(s);
    addBase(s, ME, ...PLAYER_BASE, 14);
    addBase(s, FOE, ...MASON_BASE, 16 * push);
    addCrowd(s, FOE, 9 * push, ...HILLTOP);
    addWalls(s, FOE, SUMMIT_WALL.slice(0, -PIECES_MISSING));
    addBarracks(s, Sim.NOBODY, [NORTH_BARRACKS, SOUTH_BARRACKS]);
    addBarracks(s, FOE, MASON_BARRACKS);
    Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILLTOP[0], y: HILLTOP[1], r: TOP_RADIUS } });
    return s;
  },
  step(s, dt, push) {
    const heldBefore = s.mission.held;
    watchTheTop(s, dt);
    tellTheStory(s, heldBefore);
    if (s.day === CRATE_DAY && hourOf(s) > CRATE_HOUR) {
      once(s, 'crate', () => dropCrate(s, 'reinforce', CRATE_SPOT));
    }
    raid(s, () => marchUpTheHill(s, push));
    if (s.mission.held >= DAYS_TO_HOLD) endMission(s, true);
    else if (s.mission.built >= DAYS_TO_BUILD) {
      Sim.addStruct(s, 'castle', FOE, ...HILLTOP);
      endMission(s, false, 'The tower is finished. The Mason can see everything you do.');
    }
  },
  goal: (s) => ({
    text: `Hold the hilltop: ${Math.min(DAYS_TO_HOLD, s.mission.held).toFixed(1)} of ${DAYS_TO_HOLD} days`,
    k: s.mission.held / DAYS_TO_HOLD,
    foe: s.mission.built / DAYS_TO_BUILD,
    foeText: "Mason's tower",
  }),
  marks: (s) => (s.mission.said.includes('taken') ? [] : [{ at: HILLTOP, r: TOP_RADIUS }]),
  won: ['mason', 'It was to keep watch. Not on you.', 'cross'],
};

/** Who has the top to themselves, with so many of the player's troops and of the Mason's on it. */
function holderOf(mine: number, theirs: number): PlayerId {
  if (mine && !theirs) return ME;
  if (theirs && !mine) return FOE;
  return Sim.NOBODY;
}

/** Looks who is on the top, and counts these `dt` seconds for whoever has it alone. While it is the Mason's, their wall goes up again. */
function watchTheTop(s: MissionWar<'hill'>, dt: number) {
  const notes = s.mission;
  const { zone } = notes;
  const mine = troopsNear(s, ME, zone.x, zone.y, zone.r);
  const theirs = troopsNear(s, FOE, zone.x, zone.y, zone.r);
  zone.who = holderOf(mine, theirs);
  zone.mixed = mine > 0 && theirs > 0;
  if (zone.who === ME) notes.held += dt / DAY;
  if (zone.who === FOE) {
    notes.built += dt / DAY;
    raiseWall(s, SUMMIT_WALL);
  }
  zone.k = zone.who === FOE ? notes.built / DAYS_TO_BUILD : notes.held / DAYS_TO_HOLD;
}

/** What is said as the top changes hands. `heldBefore` is for how many days the player had held it before this step. */
function tellTheStory(s: MissionWar<'hill'>, heldBefore: number) {
  const { held, built, zone } = s.mission;
  if (zone.who === ME) {
    once(s, 'taken', () => {
      announce(s, 'The top is yours. Now keep it', ME);
      speak(s, 'mason', 'I will be back at noon. Sharp.');
    });
  }
  if (held > 0.7) speakOnce(s, 'safe', 'duchess', 'I feel safe with you up there, dear.', 'glad');
  if (held > 1.3) speakOnce(s, 'bill', 'mason', 'Ask her about my bill.', 'cross');
  if (held >= DAYS_TO_HOLD / 2 && heldBefore < DAYS_TO_HOLD / 2) {
    speak(s, 'mason', 'Two sides to every hill.', 'cross');
  }
  if (built > DAYS_TO_BUILD * 0.6) {
    once(s, 'tower', () => {
      speak(s, 'duchess', 'I can see it from the bath, dear.', 'cross');
      announce(s, 'The tower is more than half built', FOE, true);
    });
  }
}

/** The Mason's march of the day. Later marches split, and the second half comes up the other side. */
function marchUpTheHill(s: MissionWar<'hill'>, push: number): March {
  const { zone } = s.mission;
  const splits = s.day > 2;
  return {
    n: (8 + s.day * 8) * push,
    x: zone.x,
    y: zone.y,
    x2: splits ? SOUTH_BARRACKS[0] : zone.x,
    y2: splits ? SOUTH_BARRACKS[1] : zone.y,
    meet: MARCH_MEETS,
  };
}
