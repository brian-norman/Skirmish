// Bedtime for bees: hold most of the Beekeeper's hives at once.
import { costumesAt, nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { troopsNear, weOwnBuildingAt } from '../holdings.ts';
import { addBase, addBarracks, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { APIARY, layOrchard, HIVES, PLAYER_LODGE, orchardWall } from '../maps/twins-orchard.ts';
import { once } from '../notes.ts';
import { beesAwake, swarm } from '../scripts/swarm.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY, hourOf } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** How many hives the player must hold at once. */
const HIVES_NEEDED = 4;
/** The day on which the honey is sold: Saturday, as 0 is Monday. */
const DEADLINE = 5;

export const honeyMission: MissionDefinition<'honey'> = {
  id: 'honey',
  push: 1.2,
  from: 'duchess',
  foe: 'bees',
  name: 'Bedtime for bees',
  task: `Hold ${HIVES_NEEDED} of the 5 hives at once`,
  piece: 'hive',
  look: costumesAt(['hive', HIVES]),
  quote:
    "The Mason's twin will sell me no more honey, dear, and tells such stories about me! Would you fetch it? All of it?",
  how: 'By day the whole swarm flies out at you. By night it sleeps. Be done before Saturday.',
  tip: 'Gather beside a hive at dusk, strike in the dark, and leave a few behind.',
  build(color, seed, push) {
    const s = blankMission(honeyMission, 1700, 1200, color, seed, push);
    layOrchard(s);
    addWalls(s, FOE, orchardWall());
    addBase(s, ME, ...PLAYER_LODGE, 24);
    addBase(s, FOE, ...APIARY, 36 * push);
    addBarracks(s, FOE, HIVES, 6 * push);
    addBarracks(s, -1, [
      [380, 330],
      [640, 1090],
    ]);
    return s; // the first is the Mason's house, with nobody in
  },
  step(s, dt, push) {
    const M = s.mission;
    const n = HIVES.filter((p) => weOwnBuildingAt(s, p)).length;
    const up = beesAwake(s);
    speakOnce(s, 'hello', 'bees', 'The bees heard you coming.');
    if (!up && s.t > DAY * 0.5 && M.night !== s.day) {
      M.night = s.day;
      if (hourOf(s) > 12) {
        M.said.includes('shh')
          ? announce(s, 'Dusk. The swarm goes to sleep')
          : speakOnce(s, 'shh', 'bees', 'Shh. Bedtime.');
      }
    }
    if (n) speakOnce(s, 'one', 'bees', 'That one was called Gerald.', 'cross');
    if (n === HIVES_NEEDED - 1) speakOnce(s, 'most', 'duchess', 'I am cutting your toast, dear!', 'glad');
    if (s.t > DAY * 0.4) speakOnce(s, 'jars', 'bees', 'Forty jars a week. For one lady?');
    if (s.t > DAY * 1.2) speakOnce(s, 'boots', 'bees', 'The bees hear boots behind the palace.');
    if (troopsNear(s, ME, 730, 420, 90) > 3) {
      speakOnce(s, 'wall', 'bees', "My twin built that wall. We don't talk.");
    }
    if (s.day === DEADLINE - 1) {
      once(s, 'last', () => announce(s, 'Friday. The honey is sold at dawn', FOE, true));
    }
    swarm(s, FOE, HIVES, Math.round(6 * push));
    if (n >= HIVES_NEEDED) endMission(s, true);
    else if (s.day >= DEADLINE) endMission(s, false, 'Saturday. The honey is sold, and the bees look smug.');
  },
  goal: (s) => {
    const n = HIVES.filter((p) => weOwnBuildingAt(s, p)).length;
    const d = DEADLINE - s.t / DAY;
    return {
      text: `Hold the hives: ${n} of ${HIVES_NEEDED}`,
      k: n / HIVES_NEEDED,
      foe: 1 - d / DEADLINE,
      foeText: `Swarm ${beesAwake(s) ? 'awake' : 'asleep'}, ${daysLeft(d)} to go`,
    };
  },
  marks: (s) => [...(s.t < 8 ? HIVES.map((p) => ({ at: p, r: 46 })) : []), ...nameTags(s, HIVES, 'Hive', 35)],
  won: ['bees', 'Take it, then. But who is that bridge for? I would ask my twin, if we spoke.'],
};
