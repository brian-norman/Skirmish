// The parade: stop the Major's columns at the bridges.
import * as Sim from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { grove } from '../maps/landscape.ts';
import { addBase, addCrowd, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { column } from '../scripts/marches.ts';
import { swarm } from '../scripts/swarm.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speak, speakOnce } from '../speech.ts';
import type { MissionDefinition } from '../types.ts';

/**
 * How much of a column takes the north bridge. Less of it after every loss: whoever loses the parade loses it there, however small the
 * columns are.
 */
const northShare = (push: number) => Math.max(0.1, Math.min(0.4, 0.4 - (1.3 - push) * 0.6));

/** It is lost once this many troops got through. */
const TOO_MANY_THROUGH = 40;
/** Where they are marching to, on the western edge. */
const PARADE_EXIT: Point = [20, 540];
/** When a column sets off, in days since the start. */
const COLUMN_TIMES = [18, 32, 46, 60, 74, 88].map((h) => h / 24);

export const paradeMission: MissionDefinition<'parade'> = {
  id: 'parade',
  push: 1.4,
  from: 'magpie',
  foe: 'major',
  pals: ['bees', 'magpie'],
  name: 'The parade',
  task: `Stop the parade: let fewer than ${TOO_MANY_THROUGH} through`,
  quote: 'The Major is marching the whole army to the palace. With drums.',
  how: 'They cross the bridges from east to west, and never look at the trees. Hide there and strike first.',
  tip: 'Put a crowd at each bridge, in the trees, before the drums start.',
  build(color, seed, push) {
    const s = blankMission(paradeMission, 1900, 1100, color, seed, push);
    s.wade = 0.15;
    s.river = [
      [1290, -90],
      [1270, 150],
      [1250, 380],
      [1260, 540],
      [1240, 760],
      [1100, 900],
      [1010, 1000],
      [990, 1200],
    ];
    s.bridges = [
      [1257, 540, 1, 0],
      [1262, 250, 1, 0],
      [1130, 872, 0.75, 0.66],
    ];
    s.hills = [
      [700, 690, 95],
      [1010, 330, 85],
    ];
    s.woods = [
      ...grove(1110, 470, 58),
      ...grove(1080, 650, 50),
      ...grove(560, 440, 60),
      ...grove(420, 670, 50),
      ...grove(1500, 300, 50),
    ];
    addBase(s, ME, 780, 940, 24);
    addBase(s, FIRST_PAL, 720, 170, 20);
    addBase(s, FIRST_PAL + 1, 240, 900, 12);
    addBarracks(s, ME, [[500, 850]], 4);
    addBarracks(s, FIRST_PAL, [[980, 140]], 4);
    addBarracks(s, -1, [
      [250, 300],
      [900, 640],
    ]);
    addBarracks(
      s,
      FOE,
      [
        [1740, 330],
        [1740, 760],
      ],
      8 * push,
    );
    Sim.addStruct(s, 'castle', FOE, 1800, 540);
    addCrowd(s, FOE, 12 * push, 1800, 540);
    Object.assign(s.players[ME].inv, { castle: 1, strike: 1 });
    Object.assign(s.mission, { march: [], through: 0 });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const n = COLUMN_TIMES.length;
    speakOnce(s, 'hello', 'bees', 'The bees will help. Until bedtime.');
    const ids = column(s, COLUMN_TIMES, (i) => [(18 + i * 7) * push, 1660, 540]);
    if (ids) {
      M.march.push(...ids);
      const split = M.sent! > 2 ? Math.ceil(ids.length * (1 - northShare(push))) : ids.length;
      Sim.order(s, FOE, ids.slice(0, split), ...PARADE_EXIT);
      if (split < ids.length) {
        Sim.order(s, FOE, ids.slice(split), 1130, 250);
        once(s, 'both', () => announce(s, 'Now they use the north bridge too', FOE, true));
      }
      announce(s, `Column ${M.sent} of ${n} sets off`, FOE, M.sent === n);
      if (M.sent === n) speak(s, 'major', 'I ride with this one! Where is my horse?');
    }
    if (M.sent) speakOnce(s, 'left', 'major', 'Left! Left! The other left!');
    if (M.sent! > 2) speakOnce(s, 'drum', 'magpie', 'I may have borrowed the drums.', 'glad');
    if (s.n % 15 === 0) {
      const on = s.troops.filter((t) => t.o === FOE && M.march.includes(t.id));
      const out = on.filter((t) => t.x < 60);
      M.march = on.filter((t) => t.x >= 60).map((t) => t.id);
      if (out.length) {
        M.through += out.length;
        s.troops = s.troops.filter((t) => !out.includes(t));
      }
      const idle = on.filter((t) => !t.moving && t.x >= 60).map((t) => t.id);
      if (idle.length) Sim.order(s, FOE, idle, ...PARADE_EXIT);
    }
    flock(s, 1, { o: FIRST_PAL + 1, from: 1, keep: 4 });
    if (M.through >= TOO_MANY_THROUGH / 2) {
      once(s, 'half', () => announce(s, 'Too many are getting through', FOE, true));
    }
    swarm(
      s,
      FIRST_PAL,
      [
        [720, 170],
        [980, 140],
        [720, 470],
      ],
      12,
    );
    if (M.through >= TOO_MANY_THROUGH) {
      endMission(s, false, 'The parade reaches the palace. The Major salutes a lamp post.');
    } else if (M.sent === n && !M.march.length) endMission(s, true);
  },
  goal: (s) => {
    const M = s.mission;
    const n = COLUMN_TIMES.length;
    return {
      text: `Stop the parade: column ${Math.min(n, (M.sent || 0) + 1)} of ${n}`,
      k: ((M.sent || 0) - (M.march.length ? 0.5 : 0)) / n,
      foe: M.through / TOO_MANY_THROUGH,
      foeText: `${M.through} of ${TOO_MANY_THROUGH} got through`,
    };
  },
  marks: (s) => (s.t < 10 ? s.bridges.slice(0, 2).map(([x, y]) => ({ at: [x, y], r: 66 })) : []),
  won: ['major', 'A tactical retreat! Which way is back?', 'cross'],
};
