// Return to sender: rob the Duchess's mail coaches.
import { ally } from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { grove } from '../maps/landscape.ts';
import { addBase, addCrowd, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { dropCrate } from '../scripts/crates.ts';
import { heist } from '../scripts/heist.ts';
import { raid } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

/** When a coach sets out, in days since the start. */
const COACH_TIMES = [12, 23, 34, 45, 56, 67, 78, 89, 100, 111].map((h) => h / 24);

/** Where coaches start: in the west, the north and the south. */
const DEPOTS: Point[] = [
  [80, 330],
  [700, 80],
  [1240, 1210],
];

/** How many the player and the Postmaster must bring home. */
const COACHES_TO_ROB = 5;
/** It is lost once this many have reached the Duchess. */
const COACHES_TO_LOSE = 4;

export const mailMission: MissionDefinition<'mail'> = {
  id: 'mail',
  push: 1.95,
  star: 'post',
  from: 'post',
  foe: 'duchess',
  pals: ['post'],
  tune: 'post',
  name: 'Return to sender',
  task: `Rob ${COACHES_TO_ROB} mail coaches before ${COACHES_TO_LOSE} reach the Duchess`,
  piece: 'coach',
  look: (s, d) => d.k === 'wagon' && 'coach',
  quote: 'The Duchess opens every letter now, hoping for a reply. That is not done. Stop them.',
  how: 'The dots show where a coach is going. Beat its guard, stand by it, and it comes home with you instead.',
  tip: 'Hide in the trees beside the road, let them walk past, and hit them from behind.',
  build(color, seed, push) {
    const s = blankMission(mailMission, 1900, 1300, color, seed, push);
    s.hills = [
      [1180, 640, 95],
      [430, 620, 80],
    ];
    s.woods = [
      ...grove(620, 250, 55),
      ...grove(1000, 400, 55),
      ...grove(1180, 130, 48),
      ...grove(1430, 930, 55),
      ...grove(1250, 820, 45),
      ...grove(820, 640, 45),
    ];
    addBase(s, ME, 270, 1010, 26);
    addBase(s, FIRST_PAL, 860, 1090, 16);
    addBase(s, FOE, 1640, 330, 24 * push);
    addBarracks(s, -1, [
      [560, 800],
      [250, 640],
      [930, 800],
      [860, 200],
    ]);
    addBarracks(
      s,
      FOE,
      [
        [1420, 560],
        [1760, 700],
      ],
      7 * push,
    );
    Object.assign(s.players[ME].inv, { strike: 1 });
    Object.assign(s.mission, { sent: 0 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const i = M.sent;
    const us = s.players.reduce((n, p) => n + (ally(s, p.id, ME) ? p.opened || 0 : 0), 0);
    const them = s.players[FOE].opened || 0;
    const n = COACH_TIMES.length;
    speakOnce(s, 'hello', 'post', 'Neither rain nor snow. This is worse.', 'cross');
    if (i < n && s.t / DAY >= COACH_TIMES[i]) {
      M.sent++;
      const [x, y] = DEPOTS[[0, 2, 1][i % 3]];
      const d = dropCrate(s, 'wagon', [x, y], FOE);
      delete d.own;
      Object.assign(d, { capBy: FOE, cap: 1, had: FOE, v: 1 });
      addCrowd(s, FOE, (8 + i * 4) * push, x, y);
      announce(s, `A coach sets out from the ${['west', 'south', 'north'][i % 3]}`);
    }
    for (const d of s.drops) if (d.capBy < 0) d.left = s.t; // they do not vanish
    if (us) speakOnce(s, 'one', 'duchess', 'That was addressed to me! Well, to somebody.', 'cross');
    if (us > 1) speakOnce(s, 'two', 'post', 'All of these have been steamed open.', 'cross');
    if (us > 2) speakOnce(s, 'bag', 'post', 'What is in the old bag at the bottom?');
    if (us > 3) speakOnce(s, 'please', 'duchess', 'Not that bag, dear. Please.');
    if (them === COACHES_TO_LOSE - 1) {
      once(s, 'close', () => announce(s, 'One more coach, and the Duchess has them all', FOE, true));
    }
    heist(s, FOE, push, { keep: 12, cap: 10 + s.day * 5 });
    heist(s, FIRST_PAL, 1, { keep: 7, cap: 9 + s.day * 3 });
    if (s.day > 1) {
      raid(s, () => {
        const [b] = s.structs.filter((b) => ally(s, b.o, ME)).sort((a, c) => c.x - a.x || a.id - c.id);
        return b && { n: (5 + s.day * 4) * push, x: b.x, y: b.y, meet: [1380, 460], home: 14 };
      });
    }
    if (us >= COACHES_TO_ROB) endMission(s, true);
    else if (them >= COACHES_TO_LOSE) {
      endMission(s, false, 'The last coach rolls in. The Duchess puts the kettle on, for the steam.');
    }
  },
  goal: (s) => {
    const us = s.players.reduce((n, p) => n + (ally(s, p.id, ME) ? p.opened || 0 : 0), 0);
    const them = s.players[FOE].opened || 0;
    return {
      text: `Rob the mail coaches: ${us} of ${COACHES_TO_ROB}`,
      k: us / COACHES_TO_ROB,
      foe: them / COACHES_TO_LOSE,
      foeText: `${them} of ${COACHES_TO_LOSE} got to the Duchess`,
    };
  },
  marks: (s) => s.drops.filter((d) => d.capBy === FOE).map((d) => ({ at: [d.x, d.y], r: 66 })),
  won: ['post', 'Six years of invitations! I sent them all back. They had no stamps.', 'cross'],
  prize: 'The Postmaster joins you. Wagons now come home twice as fast.',
};
