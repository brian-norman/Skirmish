// The high ground: hold the hilltop before the Mason has a tower on it.
import * as Sim from '../../sim.ts';
import { end } from '../ending.ts';
import { count } from '../holdings.ts';
import { HILL, ridge } from '../maps/hilltop.ts';
import { arc, base, crowd, wall } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { once } from '../notes.ts';
import { drop } from '../scripts/crates.ts';
import { raid } from '../scripts/marches.ts';
import { raise } from '../scripts/mason.ts';
import { FOE, ME } from '../seats.ts';
import { say, speak, tell } from '../speech.ts';
import { DAY, hour } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

const HOLD = 4;
const TOWER = 3;
const top = arc(...HILL, 128, 115, 245);

export const hillMission: MissionDefinition<'hill'> = {
  id: 'hill',
  push: 1.2,
  from: 'duchess',
  foe: 'mason',
  name: 'The high ground',
  task: `Hold the hilltop for ${HOLD} days`,
  piece: 'tower',
  look: (s, b) => b.o === FOE && b.x === HILL[0] && b.y === HILL[1] && 'tower',
  site: (s) => ({ at: HILL, o: FOE, k: 0.25 + (0.75 * s.mission.built) / TOWER }),
  quote:
    'The Mason built my palace, dear, and now a tower to peer over my wall. I should hate us to be watched at tea.',
  how: `Their wall only faces you, so walk round it. If they get ${TOWER} clear days up there, the tower stands.`,
  tip: 'Gather to one side of the wall first. Then climb together, not in dribs and drabs.',
  build(color, seed, push) {
    const s = start(hillMission, 1600, 1100, color, seed, push);
    ridge(s);
    base(s, ME, 240, 640, 14);
    base(s, FOE, 1370, 440, 16 * push);
    crowd(s, FOE, 9 * push, ...HILL);
    wall(s, FOE, top.slice(0, -2));
    for (const [o, x, y] of [
      [-1, 440, 280],
      [-1, 520, 890],
      [FOE, 1130, 230],
      [FOE, 1160, 800],
    ]) {
      Sim.addStruct(s, 'barracks', o, x, y);
    }
    Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILL[0], y: HILL[1], r: 92 } });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const z = M.zone;
    const mine = count(s, ME, z.x, z.y, z.r);
    const theirs = count(s, FOE, z.x, z.y, z.r);
    const was = M.held;
    z.who = mine && !theirs ? ME : theirs && !mine ? FOE : -1;
    z.mixed = mine > 0 && theirs > 0;
    if (z.who === ME) M.held += dt / DAY;
    else if (z.who === FOE) {
      M.built += dt / DAY;
      raise(s, top);
    }
    z.k = z.who === FOE ? M.built / TOWER : M.held / HOLD;
    if (z.who === ME) {
      once(s, 'taken', () => {
        say(s, 'The top is yours. Now keep it', ME);
        speak(s, 'mason', 'I will be back at noon. Sharp.');
      });
    }
    if (M.held > 0.7) tell(s, 'safe', 'duchess', 'I feel safe with you up there, dear.', 'glad');
    if (M.held > 1.3) tell(s, 'bill', 'mason', 'Ask her about my bill.', 'cross');
    if (M.held >= HOLD / 2 && was < HOLD / 2) speak(s, 'mason', 'Two sides to every hill.', 'cross');
    if (M.built > TOWER * 0.6) {
      once(s, 'tower', () => {
        speak(s, 'duchess', 'I can see it from the bath, dear.', 'cross');
        say(s, 'The tower is more than half built', FOE, true);
      });
    }
    if (s.day === 3 && hour(s) > 4) once(s, 'crate', () => drop(s, 'reinforce', [640, 830]));
    // Later marches split, and the second half comes up the other side
    raid(s, () => ({
      n: (8 + s.day * 8) * push,
      x: z.x,
      y: z.y,
      x2: s.day > 2 ? 520 : z.x,
      y2: s.day > 2 ? 890 : z.y,
      meet: [1150, 540],
    }));
    if (M.held >= HOLD) end(s, true);
    else if (M.built >= TOWER) {
      Sim.addStruct(s, 'castle', FOE, ...HILL);
      end(s, false, 'The tower is finished. The Mason can see everything you do.');
    }
  },
  goal: (s) => ({
    text: `Hold the hilltop: ${Math.min(HOLD, s.mission.held).toFixed(1)} of ${HOLD} days`,
    k: s.mission.held / HOLD,
    foe: s.mission.built / TOWER,
    foeText: "Mason's tower",
  }),
  marks: (s) => (s.mission.said.includes('taken') ? [] : [{ at: HILL, r: 92 }]),
  won: ['mason', 'It was to keep watch. Not on you.', 'cross'],
};
