// A hand with the stones: hold the quarries while the Mason builds a bridge.
import type { Point } from '../../sim/types.ts';
import { looks, named } from '../costumes.ts';
import { end } from '../ending.ts';
import { ours, owns } from '../holdings.ts';
import { flood } from '../maps/flooded-river.ts';
import { base, posts } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { FOE, ME, PAL } from '../seats.ts';
import { say, tell } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { left } from '../wording.ts';

const QUARRY: Point[] = [
  [450, 480],
  [1120, 800],
  [1210, 290],
];

const STONE = 8;
const MARKET = 5; // quarry-days for a bridge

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
  look: looks(['quarry', QUARRY]),
  quote:
    'The Duchess will pay me at last, for one more bridge. For picnics, she says. The Magpie wants my stones. Give me a hand?',
  how: 'Each quarry you hold sends stone, so take all three. Be done by Saturday.',
  tip: 'Three quarries, three guards. Move whoever stands idle at home.',
  build(color, seed, push) {
    const s = start(stonesMission, 1700, 1050, color, seed, push);
    flood(s);
    s.bridges = s.bridges.slice(1);
    base(s, ME, 210, 720, 20);
    base(s, FOE, 500, 150, 18 * push);
    base(s, PAL, 1490, 540, 16);
    posts(s, -1, QUARRY);
    posts(s, -1, [[470, 900]]);
    s.mission.stone = 0;
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const n = QUARRY.filter((p) => ours(s, p)).length;
    M.stone += (n * dt) / DAY;
    tell(s, 'hello', 'mason', "Nine o'clock. We begin.");
    if (n === 3) tell(s, 'three', 'mason', 'Three quarries. You are quick.', 'glad');
    if (QUARRY.some((p) => owns(s, FOE, p))) {
      tell(s, 'lost', 'magpie', 'It is only a rock. Or forty.', 'glad');
    }
    if (M.stone > STONE / 4) tell(s, 'quarter', 'mason', 'Measure twice. Get wet once.');
    if (M.stone > STONE / 2) tell(s, 'half', 'mason', 'Half a bridge is a pier.', 'glad');
    if (M.stone > STONE * 0.75) tell(s, 'twin', 'mason', 'My twin keeps bees. I keep walls.');
    if (s.t > DAY) tell(s, 'chair', 'magpie', 'Got the chair yet? I had that chair.');
    if (s.day === MARKET - 1) {
      once(s, 'last', () => say(s, 'Friday. The Duchess wants her bridge at dawn', FOE, true));
    }
    flock(s, push, { from: 0.5, most: 1 + (s.day >> 1), cap: 13 + s.day * 5, edge: 1.3 });
    if (M.stone >= STONE) {
      s.bridges = [[860, 525, 1, 0], ...s.bridges];
      end(s, true);
    } else if (s.day >= MARKET) end(s, false, 'Saturday, and it is still a pier.');
  },
  goal: (s) => {
    const n = QUARRY.filter((p) => ours(s, p)).length;
    const d = MARKET - s.t / DAY;
    return {
      text: `Hold the quarries: ${n} of 3`,
      k: s.mission.stone / STONE,
      foe: 1 - d / MARKET,
      foeText: `Bridge is due in ${left(d)}`,
    };
  },
  marks: (s) => [
    ...QUARRY.filter((p) => !ours(s, p)).map((p) => ({ at: p, r: 46 })),
    ...named(s, QUARRY, 'Quarry'),
  ],
  won: ['mason', 'That will stand a hundred years. Good hands, you have.', 'glad'],
};
