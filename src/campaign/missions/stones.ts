// A hand with the stones: hold the quarries while the Mason builds a bridge.
import type { Point } from '../../sim/types.ts';
import { costumesAt, nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { weOwnBuildingAt, ownsBuildingAt } from '../holdings.ts';
import { layFloodedRiver } from '../maps/flooded-river.ts';
import { addBase, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** Where the quarries are. */
const QUARRIES: Point[] = [
  [450, 480],
  [1120, 800],
  [1210, 290],
];

/** What the bridge takes, in days for which a quarry is held, added up over the quarries. */
const STONE_NEEDED = 8;
/** The day by which the bridge is due: Saturday, as 0 is Monday. */
const DEADLINE = 5;

export const stonesMission: MissionDefinition<'stones'> = {
  id: 'stones',
  push: 1.4,
  star: 'mason',
  from: 'mason',
  foe: 'magpie',
  pals: ['mason'],
  name: 'A hand with the stones',
  task: 'Hold the quarries until the bridge is built',
  piece: 'quarry',
  look: costumesAt(['quarry', QUARRIES]),
  quote:
    'The Duchess will pay me at last, for one more bridge. For picnics, she says. The Magpie wants my stones. Give me a hand?',
  how: 'Each quarry you hold sends stone, so take all three. Be done by Saturday.',
  tip: 'Three quarries, three guards. Move whoever stands idle at home.',
  build(color, seed, push) {
    const s = blankMission(stonesMission, 1700, 1050, color, seed, push);
    layFloodedRiver(s);
    s.bridges = s.bridges.slice(1);
    addBase(s, ME, 210, 720, 20);
    addBase(s, FOE, 500, 150, 18 * push);
    addBase(s, FIRST_PAL, 1490, 540, 16);
    addBarracks(s, -1, QUARRIES);
    addBarracks(s, -1, [[470, 900]]);
    s.mission.stone = 0;
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const n = QUARRIES.filter((p) => weOwnBuildingAt(s, p)).length;
    M.stone += (n * dt) / DAY;
    speakOnce(s, 'hello', 'mason', "Nine o'clock. We begin.");
    if (n === 3) speakOnce(s, 'three', 'mason', 'Three quarries. You are quick.', 'glad');
    if (QUARRIES.some((p) => ownsBuildingAt(s, FOE, p))) {
      speakOnce(s, 'lost', 'magpie', 'It is only a rock. Or forty.', 'glad');
    }
    if (M.stone > STONE_NEEDED / 4) speakOnce(s, 'quarter', 'mason', 'Measure twice. Get wet once.');
    if (M.stone > STONE_NEEDED / 2) speakOnce(s, 'half', 'mason', 'Half a bridge is a pier.', 'glad');
    if (M.stone > STONE_NEEDED * 0.75) speakOnce(s, 'twin', 'mason', 'My twin keeps bees. I keep walls.');
    if (s.t > DAY) speakOnce(s, 'chair', 'magpie', 'Got the chair yet? I had that chair.');
    if (s.day === DEADLINE - 1) {
      once(s, 'last', () => announce(s, 'Friday. The Duchess wants her bridge at dawn', FOE, true));
    }
    flock(s, push, { from: 0.5, most: 1 + (s.day >> 1), cap: 13 + s.day * 5, edge: 1.3 });
    if (M.stone >= STONE_NEEDED) {
      s.bridges = [[860, 525, 1, 0], ...s.bridges];
      endMission(s, true);
    } else if (s.day >= DEADLINE) endMission(s, false, 'Saturday, and it is still a pier.');
  },
  goal: (s) => {
    const n = QUARRIES.filter((p) => weOwnBuildingAt(s, p)).length;
    const d = DEADLINE - s.t / DAY;
    return {
      text: `Hold the quarries: ${n} of 3`,
      k: s.mission.stone / STONE_NEEDED,
      foe: 1 - d / DEADLINE,
      foeText: `Bridge is due in ${daysLeft(d)}`,
    };
  },
  marks: (s) => [
    ...QUARRIES.filter((p) => !weOwnBuildingAt(s, p)).map((p) => ({ at: p, r: 46 })),
    ...nameTags(s, QUARRIES, 'Quarry'),
  ],
  won: ['mason', 'That will stand a hundred years. Good hands, you have.', 'glad'],
};
