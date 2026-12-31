// Bedtime for bees: hold most of the Beekeeper's hives at once.
import { looks, named } from '../costumes.ts';
import { end } from '../ending.ts';
import { count, ours } from '../holdings.ts';
import { base, posts, wall } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { APIARY, grove2, HIVE, LODGE, oldWall } from '../maps/twins-orchard.ts';
import { once } from '../notes.ts';
import { awake, swarm } from '../scripts/swarm.ts';
import { FOE, ME } from '../seats.ts';
import { say, tell } from '../speech.ts';
import { DAY, hour } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { left } from '../wording.ts';

const HIVES = 4;
const BREAKFAST = 5;

export const honeyMission: MissionDefinition<'honey'> = {
  id: 'honey',
  push: 1.2,
  from: 'duchess',
  foe: 'bees',
  name: 'Bedtime for bees',
  task: `Hold ${HIVES} of the 5 hives at once`,
  piece: 'hive',
  look: looks(['hive', HIVE]),
  quote:
    "The Mason's twin will sell me no more honey, dear, and tells such stories about me! Would you fetch it? All of it?",
  how: 'By day the whole swarm flies out at you. By night it sleeps. Be done before Saturday.',
  tip: 'Gather beside a hive at dusk, strike in the dark, and leave a few behind.',
  build(color, seed, push) {
    const s = start(honeyMission, 1700, 1200, color, seed, push);
    grove2(s);
    wall(s, FOE, oldWall());
    base(s, ME, ...LODGE, 24);
    base(s, FOE, ...APIARY, 36 * push);
    posts(s, FOE, HIVE, 6 * push);
    posts(s, -1, [
      [380, 330],
      [640, 1090],
    ]);
    return s; // the first is the Mason's house, with nobody in
  },
  step(s, dt, push) {
    const M = s.mission;
    const n = HIVE.filter((p) => ours(s, p)).length;
    const up = awake(s);
    tell(s, 'hello', 'bees', 'The bees heard you coming.');
    if (!up && s.t > DAY * 0.5 && M.night !== s.day) {
      M.night = s.day;
      if (hour(s) > 12) {
        M.said.includes('shh')
          ? say(s, 'Dusk. The swarm goes to sleep')
          : tell(s, 'shh', 'bees', 'Shh. Bedtime.');
      }
    }
    if (n) tell(s, 'one', 'bees', 'That one was called Gerald.', 'cross');
    if (n === HIVES - 1) tell(s, 'most', 'duchess', 'I am cutting your toast, dear!', 'glad');
    if (s.t > DAY * 0.4) tell(s, 'jars', 'bees', 'Forty jars a week. For one lady?');
    if (s.t > DAY * 1.2) tell(s, 'boots', 'bees', 'The bees hear boots behind the palace.');
    if (count(s, ME, 730, 420, 90) > 3) tell(s, 'wall', 'bees', "My twin built that wall. We don't talk.");
    if (s.day === BREAKFAST - 1) {
      once(s, 'last', () => say(s, 'Friday. The honey is sold at dawn', FOE, true));
    }
    swarm(s, FOE, HIVE, Math.round(6 * push));
    if (n >= HIVES) end(s, true);
    else if (s.day >= BREAKFAST) end(s, false, 'Saturday. The honey is sold, and the bees look smug.');
  },
  goal: (s) => {
    const n = HIVE.filter((p) => ours(s, p)).length;
    const d = BREAKFAST - s.t / DAY;
    return {
      text: `Hold the hives: ${n} of ${HIVES}`,
      k: n / HIVES,
      foe: 1 - d / BREAKFAST,
      foeText: `Swarm ${awake(s) ? 'awake' : 'asleep'}, ${left(d)} to go`,
    };
  },
  marks: (s) => [...(s.t < 8 ? HIVE.map((p) => ({ at: p, r: 46 })) : []), ...named(s, HIVE, 'Hive', 35)],
  won: ['bees', 'Take it, then. But who is that bridge for? I would ask my twin, if we spoke.'],
};
