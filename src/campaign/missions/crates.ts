// Finders keepers: open more crates than the Magpie.
import * as Sim from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { grove } from '../maps/landscape.ts';
import { addBase } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { dropCrate } from '../scripts/crates.ts';
import { flock } from '../scripts/flock.ts';
import { FOE, ME } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import type { MissionDefinition } from '../types.ts';

/** Whoever opens this many first has won. */
const CRATES_TO_WIN = 7;

/** Where crates fall: the first three in this order, the others by chance. */
const LANDING_SPOTS: Point[] = [
  [620, 420],
  [890, 640],
  [560, 690],
  [960, 400],
  [760, 300],
  [745, 760],
  [1080, 590],
  [420, 470],
];

export const cratesMission: MissionDefinition<'crates'> = {
  id: 'crates',
  push: 0.6,
  from: 'duchess',
  foe: 'magpie',
  name: 'Finders keepers',
  task: `Open ${CRATES_TO_WIN} crates before the Magpie`,
  quote:
    'Welcome, my dear! The house is yours, for as long as you like. Would you fetch me those crates, before that bird does?',
  how: 'Stand in the ring until the dial fills. Set off while the crate is still in the air.',
  tip: 'Only the crate matters. Send everyone near it at once, and be there when it lands.',
  build(color, seed, push) {
    const s = blankMission(cratesMission, 1500, 1050, color, seed, push);
    s.hills = [[750, 525, 105]];
    s.woods = [...grove(500, 215, 50), ...grove(1010, 850, 50), ...grove(330, 900, 42)];
    addBase(s, ME, 210, 600, 16);
    addBase(s, FOE, 1290, 450, 16 * push);
    for (const [x, y] of [
      [330, 250],
      [560, 900],
      [1170, 800],
      [940, 170],
    ]) {
      Sim.addStruct(s, 'barracks', -1, x, y);
    }
    Object.assign(s.mission, { n: 0, at: 6 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const got = s.players.map((p) => p.opened || 0);
    if (s.t >= M.at && s.drops.length < 2) {
      // the first few always fall in the same places, two at a time later on
      const free = LANDING_SPOTS.filter(
        ([x, y]) =>
          !s.drops.some((d) => lengthOf(d.x - x, d.y - y) < 330) && (x !== M.last?.[0] || y !== M.last?.[1]),
      );
      const spot = M.n < 3 ? LANDING_SPOTS[M.n] : free[Math.floor(Sim.rnd(s) * free.length)];
      dropCrate(
        s,
        (['reinforce', 'rush', 'strike', 'reinforce', 'turncoat', 'rush'] as const)[M.n % 6],
        spot,
      );
      M.last = spot;
      M.n++;
      M.at = s.t + (M.n > 3 && M.n % 2 ? 3 : 19);
    }
    if (s.t > 3) speakOnce(s, 'cake', 'duchess', 'There is a cake on your doorstep, dear.', 'glad');
    if (s.t > 40) speakOnce(s, 'stair', 'magpie', 'Nice house. Does the stair still squeak?');
    if (got[FOE]) speakOnce(s, 'first', 'magpie', 'Finders keepers.', 'glad');
    if (got[ME] >= 2) speakOnce(s, 'two', 'duchess', 'Oh, beautifully done, dear!', 'glad');
    if (got[ME] >= 3) speakOnce(s, 'three', 'magpie', 'You are meant to let me have some.', 'cross');
    if (got[ME] >= 5) speakOnce(s, 'five', 'duchess', 'I do love watching you all share.', 'glad');
    if (got[FOE] === CRATES_TO_WIN - 1) {
      once(s, 'close', () => announce(s, 'The Magpie needs one more crate', FOE, true));
    }
    flock(s, push, { from: 2 });
    if (got[ME] >= CRATES_TO_WIN) endMission(s, true);
    else if (got[FOE] >= CRATES_TO_WIN) endMission(s, false, 'The Magpie skips off with the last crate.');
  },
  goal: (s) => {
    const [a, b] = s.players.map((p) => p.opened || 0);
    return {
      text: `Open ${CRATES_TO_WIN} crates: ${a} of ${CRATES_TO_WIN}`,
      k: a / CRATES_TO_WIN,
      foe: b / CRATES_TO_WIN,
      foeText: `Magpie: ${b} of ${CRATES_TO_WIN}`,
    };
  },
  marks: () => [],
  won: ['magpie', "I didn't want it anyway. Ever wonder who drops them?", 'cross'],
};
