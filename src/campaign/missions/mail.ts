// Return to sender: rob the Duchess's mail coaches.
import { ally } from '../../sim.ts';
import type { MissionWar, Point } from '../../sim/types.ts';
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

/** The one friend. */
const POSTMASTER = FIRST_PAL;

/** When a coach sets out, in days since the start. */
const COACH_TIMES = [12, 23, 34, 45, 56, 67, 78, 89, 100, 111].map((hour) => hour / 24);

/** Where coaches start, one after the other. */
const DEPOTS: { side: string; at: Point }[] = [
  { side: 'west', at: [80, 330] },
  { side: 'south', at: [1240, 1210] },
  { side: 'north', at: [700, 80] },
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
  look: (s, wearer) => wearer.k === 'wagon' && 'coach',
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
    addBase(s, POSTMASTER, 860, 1090, 16);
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
    const robbed = coachesRobbed(s);
    const delivered = coachesDelivered(s);
    speakOnce(s, 'hello', 'post', 'Neither rain nor snow. This is worse.', 'cross');
    sendCoach(s, push);
    keepLeftCoaches(s);
    tellStory(s, robbed, delivered);
    heist(s, FOE, push, { keep: 12, cap: 10 + s.day * 5 });
    heist(s, POSTMASTER, 1, { keep: 7, cap: 9 + s.day * 3 });
    if (s.day > 1) marchOnEasternmost(s, push);
    if (robbed >= COACHES_TO_ROB) endMission(s, true);
    else if (delivered >= COACHES_TO_LOSE) {
      endMission(s, false, 'The last coach rolls in. The Duchess puts the kettle on, for the steam.');
    }
  },
  goal: (s) => {
    const robbed = coachesRobbed(s);
    const delivered = coachesDelivered(s);
    return {
      text: `Rob the mail coaches: ${robbed} of ${COACHES_TO_ROB}`,
      k: robbed / COACHES_TO_ROB,
      foe: delivered / COACHES_TO_LOSE,
      foeText: `${delivered} of ${COACHES_TO_LOSE} got to the Duchess`,
    };
  },
  marks: (s) => s.drops.filter((drop) => drop.capBy === FOE).map((drop) => ({ at: [drop.x, drop.y], r: 66 })),
  won: ['post', 'Six years of invitations! I sent them all back. They had no stamps.', 'cross'],
  prize: 'The Postmaster joins you. Wagons now come home twice as fast.',
};

/** How many coaches the player and the Postmaster have brought home. */
const coachesRobbed = (s: MissionWar) =>
  s.players.reduce((n, player) => n + (ally(s, player.id, ME) ? player.opened || 0 : 0), 0);

/** How many have reached the Duchess. */
const coachesDelivered = (s: MissionWar) => s.players[FOE].opened || 0;

/** The next coach sets out at its hour, already on the move and with a guard, a bigger one each time. */
function sendCoach(s: MissionWar<'mail'>, push: number) {
  const notes = s.mission;
  const i = notes.sent;
  if (i >= COACH_TIMES.length || s.t / DAY < COACH_TIMES[i]) return;
  notes.sent++;
  const { side, at } = DEPOTS[i % DEPOTS.length];
  const coach = dropCrate(s, 'wagon', at, FOE);
  delete coach.own; // it is on the ground at once, but in nobody's hoard
  Object.assign(coach, { capBy: FOE, cap: 1, had: FOE, v: 1 });
  addCrowd(s, FOE, (8 + i * 4) * push, ...at);
  announce(s, `A coach sets out from the ${side}`);
}

/** Coaches that nobody walks do not vanish. */
function keepLeftCoaches(s: MissionWar) {
  for (const drop of s.drops) if (drop.capBy < 0) drop.left = s.t;
}

/** What is said as coaches come home, to the one or the other. */
function tellStory(s: MissionWar<'mail'>, robbed: number, delivered: number) {
  if (robbed > 0) speakOnce(s, 'one', 'duchess', 'That was addressed to me! Well, to somebody.', 'cross');
  if (robbed > 1) speakOnce(s, 'two', 'post', 'All of these have been steamed open.', 'cross');
  if (robbed > 2) speakOnce(s, 'bag', 'post', 'What is in the old bag at the bottom?');
  if (robbed > 3) speakOnce(s, 'please', 'duchess', 'Not that bag, dear. Please.');
  if (delivered === COACHES_TO_LOSE - 1) {
    once(s, 'close', () => announce(s, 'One more coach, and the Duchess has them all', FOE, true));
  }
}

/** At noon the Duchess marches on whatever the player and the Postmaster have furthest to the east. */
function marchOnEasternmost(s: MissionWar<'mail'>, push: number) {
  raid(s, () => {
    const [target] = s.structs
      .filter((struct) => ally(s, struct.o, ME))
      .sort((a, b) => b.x - a.x || a.id - b.id);
    return target && { n: (5 + s.day * 4) * push, x: target.x, y: target.y, meet: [1380, 460], home: 14 };
  });
}
