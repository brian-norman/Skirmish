// Sign here: walk more wagons home than the Magpie.
import * as Sim from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { end } from '../ending.ts';
import { hyp } from '../geometry.ts';
import { grove } from '../maps/landscape.ts';
import { base, posts } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { once } from '../notes.ts';
import { drop } from '../scripts/crates.ts';
import { flock } from '../scripts/flock.ts';
import { heist } from '../scripts/heist.ts';
import { FOE, ME } from '../seats.ts';
import { say, tell } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

const PARCELS = 4;

const DROPS: Point[] = [
  [610, 570],
  [1010, 560],
  [520, 250],
  [1010, 900],
  [660, 900],
  [1000, 230],
];

export const parcelsMission: MissionDefinition<'parcels'> = {
  id: 'parcels',
  push: 1,
  star: 'post',
  from: 'post',
  foe: 'magpie',
  tune: 'post',
  name: 'Sign here',
  task: `Get ${PARCELS} wagons home before the Magpie does`,
  piece: 'wagon',
  quote: 'You know the Duchess? I send her letters back. No stamps. Now parcels are falling. Sign?',
  how: 'Too heavy to open. Stand by a wagon and your troops walk it home. Chase off a crew, and it is yours.',
  tip: 'Let the Magpie do the work: wait by the dots, and rob them near your side.',
  build(color, seed, push) {
    const s = start(parcelsMission, 1600, 1150, color, seed, push);
    s.river = [
      [800, -90],
      [790, 80],
      [812, 250],
      [790, 420],
      [806, 600],
      [826, 780],
      [800, 950],
      [806, 1240],
    ];
    s.bridges = [
      [809, 330, 1, 0],
      [818, 800, 1, 0],
    ];
    s.hills = [
      [430, 420, 85],
      [1180, 740, 85],
    ];
    s.woods = [
      ...grove(600, 740, 45),
      ...grove(1010, 390, 45),
      ...grove(300, 1010, 45),
      ...grove(1320, 160, 45),
    ];
    base(s, ME, 220, 720, 18);
    base(s, FOE, 1390, 430, 18 * push);
    posts(s, -1, [
      [250, 240],
      [560, 1030],
      [1060, 1050],
      [1090, 120],
    ]);
    posts(s, FOE, [[1420, 900]], 4 * push);
    Object.assign(s.mission, { n: 0, at: 5 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const got = s.players.map((p) => p.opened || 0);
    const wagons = s.drops.length;
    if (s.t >= M.at && wagons < 2) {
      const free = DROPS.filter(
        (p) =>
          !s.drops.some((d) => hyp(d.x - p[0], d.y - p[1]) < 330) &&
          (p[0] !== M.last?.[0] || p[1] !== M.last?.[1]),
      );
      const spot = M.n < 2 ? DROPS[M.n] : free[Math.floor(Sim.rnd(s) * free.length)];
      drop(s, 'wagon', spot);
      M.last = spot;
      M.n++;
      M.at = s.t + (M.n % 2 ? 14 : 24);
    }
    for (const d of s.drops) if (d.capBy < 0 && s.t > d.at) d.left = s.t; // nobody loses the Postmaster's parcels
    if (s.t > 3) tell(s, 'hello', 'post', 'Fragile. That means do not.');
    if (s.drops.some((d) => d.had === FOE)) tell(s, 'horse', 'magpie', 'I am only minding it.', 'glad');
    if (s.drops.some((d) => d.capBy === ME && d.cap >= 1)) {
      tell(s, 'sign', 'post', 'Sign here. And here. And here.');
    }
    if (got[ME] > 1) tell(s, 'nice', 'post', 'A whole sack, every week. Rules are rules.');
    if (got[ME] > 2) tell(s, 'any', 'duchess', 'Any letters for me, dear? No? Never mind.');
    if (s.t > DAY) tell(s, 'next', 'magpie', 'First the chair. Then her guard. Then the door.');
    if (got[FOE] > 1) tell(s, 'loss', 'post', 'That one was not addressed to you.', 'cross');
    if (got[FOE] === PARCELS - 1) {
      once(s, 'close', () => say(s, 'The Magpie needs one more wagon', FOE, true));
    }
    heist(s, FOE, push);
    flock(s, push, { from: 1.5, most: 1, cap: 8 + s.day * 3 });
    if (got[ME] >= PARCELS) end(s, true);
    else if (got[FOE] >= PARCELS) end(s, false, 'The Magpie signs for the last one. With your name.');
  },
  goal: (s) => {
    const [a, b] = s.players.map((p) => p.opened || 0);
    return {
      text: `Bring wagons home: ${a} of ${PARCELS}`,
      k: a / PARCELS,
      foe: b / PARCELS,
      foeText: `Magpie: ${b} of ${PARCELS}`,
    };
  },
  marks: () => [],
  won: ['post', 'All signed for. Funny, though. That is the wax on her letters.'],
};
