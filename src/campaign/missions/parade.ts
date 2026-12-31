// The parade: stop the Major's columns at the bridges.
import * as Sim from '../../sim.ts';
import type { MissionWar, Point, TroopId } from '../../sim/types.ts';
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

/** The friends, by their seats. */
const BEES = FIRST_PAL;
const MAGPIE = FIRST_PAL + 1;

/**
 * How much of a column takes the north bridge. Less of it after every loss: whoever loses the parade loses it there, however small the
 * columns are.
 */
export const northShare = (push: number) => Math.max(0.1, Math.min(0.4, 0.4 - (1.3 - push) * 0.6));

/** It is lost once this many troops got through. */
const TOO_MANY_THROUGH = 40;
/** Where they are marching to, on the western edge. */
const PARADE_EXIT: Point = [20, 540];
/** When a column sets off, in days since the start. */
const COLUMN_TIMES = [18, 32, 46, 60, 74, 88].map((hour) => hour / 24);
/** Where a column forms up, in the east. */
const COLUMN_FROM: Point = [1660, 540];
/** So many columns take the big bridge together. The later ones use the north bridge too. */
const UNDIVIDED_COLUMNS = 2;
/** The near side of the north bridge, where that part of a column goes first. */
const PAST_NORTH_BRIDGE: Point = [1130, 250];
/** Whoever is west of this has got through. */
const THROUGH_WEST_OF = 60;
/** Steps between two looks at how far the parade has come. */
const STEPS_BETWEEN_LOOKS = 15;

/** What the bees look after: the Beekeeper's base, the barracks beside it and the woods to the south of them. How many stay at home. */
const BEES_SPOTS: Point[] = [
  [720, 170],
  [980, 140],
  [720, 470],
];
const BEES_AT_HOME = 12;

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
    addBase(s, BEES, 720, 170, 20);
    addBase(s, MAGPIE, 240, 900, 12);
    addBarracks(s, ME, [[500, 850]], 4);
    addBarracks(s, BEES, [[980, 140]], 4);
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
    speakOnce(s, 'hello', 'bees', 'The bees will help. Until bedtime.');
    const ids = column(s, COLUMN_TIMES, (i) => [(18 + i * 7) * push, ...COLUMN_FROM]);
    if (ids) sendColumn(s, push, ids);
    tellStory(s);
    if (s.n % STEPS_BETWEEN_LOOKS === 0) watchTheMarch(s);
    flock(s, 1, { o: MAGPIE, from: 1, keep: 4 });
    if (s.mission.through >= TOO_MANY_THROUGH / 2) {
      once(s, 'half', () => announce(s, 'Too many are getting through', FOE, true));
    }
    swarm(s, BEES, BEES_SPOTS, BEES_AT_HOME);
    decide(s);
  },
  goal: (s) => {
    const { march, through, sent = 0 } = s.mission;
    const columns = COLUMN_TIMES.length;
    return {
      text: `Stop the parade: column ${Math.min(columns, sent + 1)} of ${columns}`,
      k: (sent - (march.length ? 0.5 : 0)) / columns,
      foe: through / TOO_MANY_THROUGH,
      foeText: `${through} of ${TOO_MANY_THROUGH} got through`,
    };
  },
  marks: (s) => (s.t < 10 ? s.bridges.slice(0, 2).map(([x, y]) => ({ at: [x, y], r: 66 })) : []),
  won: ['major', 'A tactical retreat! Which way is back?', 'cross'],
};

/** A column that has formed up sets off for the palace. From the third on, a part of it takes the north bridge. */
function sendColumn(s: MissionWar<'parade'>, push: number, ids: TroopId[]) {
  const notes = s.mission;
  const { sent = 0 } = notes; // this one included
  const isLast = sent === COLUMN_TIMES.length;
  notes.march.push(...ids);
  const split = sent > UNDIVIDED_COLUMNS ? Math.ceil(ids.length * (1 - northShare(push))) : ids.length;
  Sim.order(s, FOE, ids.slice(0, split), ...PARADE_EXIT);
  if (split < ids.length) {
    Sim.order(s, FOE, ids.slice(split), ...PAST_NORTH_BRIDGE);
    once(s, 'both', () => announce(s, 'Now they use the north bridge too', FOE, true));
  }
  announce(s, `Column ${sent} of ${COLUMN_TIMES.length} sets off`, FOE, isLast);
  if (isLast) speak(s, 'major', 'I ride with this one! Where is my horse?');
}

/** What is said as the columns set off. */
function tellStory(s: MissionWar<'parade'>) {
  const { sent = 0 } = s.mission;
  if (sent > 0) speakOnce(s, 'left', 'major', 'Left! Left! The other left!');
  if (sent > 2) speakOnce(s, 'drum', 'magpie', 'I may have borrowed the drums.', 'glad');
}

/** Takes whoever has got through off the map, and counts them. Whoever has stopped on the way is sent on. */
function watchTheMarch(s: MissionWar<'parade'>) {
  const notes = s.mission;
  const marching = s.troops.filter((troop) => troop.o === FOE && notes.march.includes(troop.id));
  const through = marching.filter((troop) => troop.x < THROUGH_WEST_OF);
  const onTheWay = marching.filter((troop) => troop.x >= THROUGH_WEST_OF);
  notes.march = onTheWay.map((troop) => troop.id);
  if (through.length) {
    notes.through += through.length;
    s.troops = s.troops.filter((troop) => !through.includes(troop));
  }
  const stopped = onTheWay.filter((troop) => !troop.moving).map((troop) => troop.id);
  if (stopped.length) Sim.order(s, FOE, stopped, ...PARADE_EXIT);
}

/** Lost once too many got through, and won once the last column is no more. */
function decide(s: MissionWar<'parade'>) {
  const { march, through, sent } = s.mission;
  if (through >= TOO_MANY_THROUGH) {
    endMission(s, false, 'The parade reaches the palace. The Major salutes a lamp post.');
  } else if (sent === COLUMN_TIMES.length && !march.length) endMission(s, true);
}
