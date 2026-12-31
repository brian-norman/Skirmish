// The high ground: hold the hilltop before the Mason has a tower on it.
import * as Sim from '../../sim.ts';
import { endMission } from '../ending.ts';
import { troopsNear } from '../holdings.ts';
import { HILLTOP, layHilltop } from '../maps/hilltop.ts';
import { wallArc, addBase, addCrowd, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { dropCrate } from '../scripts/crates.ts';
import { raid } from '../scripts/marches.ts';
import { raiseWall } from '../scripts/mason.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speak, speakOnce } from '../speech.ts';
import { DAY, hourOf } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

/** It is won once the player has held the top for this many days. */
const DAYS_TO_HOLD = 4;
/** It is lost once the Mason has: then the tower stands. */
const DAYS_TO_BUILD = 3;
/** The Mason's wall round the west of the top, the side that faces the player. */
const SUMMIT_WALL = wallArc(...HILLTOP, 128, 115, 245);

export const hillMission: MissionDefinition<'hill'> = {
  id: 'hill',
  push: 1.2,
  from: 'duchess',
  foe: 'mason',
  name: 'The high ground',
  task: `Hold the hilltop for ${DAYS_TO_HOLD} days`,
  piece: 'tower',
  look: (s, b) => b.o === FOE && b.x === HILLTOP[0] && b.y === HILLTOP[1] && 'tower',
  site: (s) => ({ at: HILLTOP, o: FOE, k: 0.25 + (0.75 * s.mission.built) / DAYS_TO_BUILD }),
  quote:
    'The Mason built my palace, dear, and now a tower to peer over my wall. I should hate us to be watched at tea.',
  how: `Their wall only faces you, so walk round it. If they get ${DAYS_TO_BUILD} clear days up there, the tower stands.`,
  tip: 'Gather to one side of the wall first. Then climb together, not in dribs and drabs.',
  build(color, seed, push) {
    const s = blankMission(hillMission, 1600, 1100, color, seed, push);
    layHilltop(s);
    addBase(s, ME, 240, 640, 14);
    addBase(s, FOE, 1370, 440, 16 * push);
    addCrowd(s, FOE, 9 * push, ...HILLTOP);
    addWalls(s, FOE, SUMMIT_WALL.slice(0, -2));
    for (const [o, x, y] of [
      [-1, 440, 280],
      [-1, 520, 890],
      [FOE, 1130, 230],
      [FOE, 1160, 800],
    ]) {
      Sim.addStruct(s, 'barracks', o, x, y);
    }
    Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILLTOP[0], y: HILLTOP[1], r: 92 } });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const z = M.zone;
    const mine = troopsNear(s, ME, z.x, z.y, z.r);
    const theirs = troopsNear(s, FOE, z.x, z.y, z.r);
    const was = M.held;
    z.who = mine && !theirs ? ME : theirs && !mine ? FOE : -1;
    z.mixed = mine > 0 && theirs > 0;
    if (z.who === ME) M.held += dt / DAY;
    else if (z.who === FOE) {
      M.built += dt / DAY;
      raiseWall(s, SUMMIT_WALL);
    }
    z.k = z.who === FOE ? M.built / DAYS_TO_BUILD : M.held / DAYS_TO_HOLD;
    if (z.who === ME) {
      once(s, 'taken', () => {
        announce(s, 'The top is yours. Now keep it', ME);
        speak(s, 'mason', 'I will be back at noon. Sharp.');
      });
    }
    if (M.held > 0.7) speakOnce(s, 'safe', 'duchess', 'I feel safe with you up there, dear.', 'glad');
    if (M.held > 1.3) speakOnce(s, 'bill', 'mason', 'Ask her about my bill.', 'cross');
    if (M.held >= DAYS_TO_HOLD / 2 && was < DAYS_TO_HOLD / 2) {
      speak(s, 'mason', 'Two sides to every hill.', 'cross');
    }
    if (M.built > DAYS_TO_BUILD * 0.6) {
      once(s, 'tower', () => {
        speak(s, 'duchess', 'I can see it from the bath, dear.', 'cross');
        announce(s, 'The tower is more than half built', FOE, true);
      });
    }
    if (s.day === 3 && hourOf(s) > 4) once(s, 'crate', () => dropCrate(s, 'reinforce', [640, 830]));
    // Later marches split, and the second half comes up the other side
    raid(s, () => ({
      n: (8 + s.day * 8) * push,
      x: z.x,
      y: z.y,
      x2: s.day > 2 ? 520 : z.x,
      y2: s.day > 2 ? 890 : z.y,
      meet: [1150, 540],
    }));
    if (M.held >= DAYS_TO_HOLD) endMission(s, true);
    else if (M.built >= DAYS_TO_BUILD) {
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
  marks: (s) => (s.mission.said.includes('taken') ? [] : [{ at: HILLTOP, r: 92 }]),
  won: ['mason', 'It was to keep watch. Not on you.', 'cross'],
};
