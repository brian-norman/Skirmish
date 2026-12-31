// The big hammer: break into the three gatehouses with the siege crate, and free the Mason.
import * as Sim from '../../sim.ts';
import type { Drop, MissionWar, PlayerId, Point, Struct } from '../../sim/types.ts';
import { costumesAt, nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { troopsNear, baseOf, weOwnBuildingAt } from '../holdings.ts';
import { grove } from '../maps/landscape.ts';
import { wallArc, addBase, addCrowd, addBarracks, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { pounce, raid } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** A friend who marches at noon. */
interface Helper {
  o: PlayerId;
  /** Where their base is. */
  base: Point;
  /** Where they gather. */
  meet: Point;
}
/** The Beekeeper and the Major, by their seats. */
const HELPERS: [bees: Helper, major: Helper] = [
  { o: FIRST_PAL, base: [300, 230], meet: [700, 330] },
  { o: FIRST_PAL + 1, base: [420, 990], meet: [760, 960] },
];

/** Where the gatehouses are. The first is the one right in front of the Duchess's base. */
const GATEHOUSES: Point[] = [
  [1180, 575],
  [1180, 245],
  [1180, 905],
];

/** The day on which they throw away the key: the second Monday, as 0 is the first. */
const DEADLINE = 7;

/** The radius of each ring of walls round a gatehouse. */
const WALL_RINGS = [78, 116, 154];

/** Everyone sets off for the hammer this many seconds before it lands. */
const HEAD_START = 7;
/** How many stay at home then, of the Duchess's and of each friend's. */
const DUCHESS_AT_HOME = 14;
const HELPER_AT_HOME = 8;
/** Where the troops gather that the Duchess gets with the hammer: between the gates and her base. */
const HAMMER_MARCH_FROM: Point = [1330, 700];
/** Of the others, whoever is idle west of this goes along. */
const WEST_OF_THE_GATES = 1000;

/** Friends go for a gatehouse only beside the player: with more than this many of the player's troops this near to it. */
const PLAYER_IS_THERE = 8;
const BESIDE_THE_PLAYER = 230;

export const hammerMission: MissionDefinition<'hammer'> = {
  id: 'hammer',
  push: 2.2,
  star: 'mason',
  from: 'bees',
  foe: 'duchess',
  pals: ['bees', 'major'],
  name: 'The big hammer',
  task: 'Take all 3 gatehouses before Monday',
  piece: 'gate',
  look: costumesAt(['gate', GATEHOUSES]),
  quote: 'She has locked my twin up, behind three gates. We had only just started speaking.',
  how: "The Mason's hammer falls at every dawn. Hold its ring, and for a day walls break four times as fast. Hers mend overnight.",
  tip: 'Be in the ring at dawn with everyone, then go straight for a gatehouse while the hammer lasts. Leave a guard in each.',
  build(color, seed, push) {
    const s = blankMission(hammerMission, 1700, 1150, color, seed, push);
    s.scripted = false;
    s.final = 0;
    s.siegeAt = DAY;
    s.hills = [
      [760, 860, 95],
      [820, 240, 90],
    ];
    s.woods = [...grove(560, 420, 50), ...grove(930, 1050, 45), ...grove(1440, 170, 45)];
    addBase(s, ME, 240, 640, 26);
    addBase(s, HELPERS[0].o, ...HELPERS[0].base, 16);
    addBase(s, HELPERS[1].o, ...HELPERS[1].base, 14);
    addBase(s, FOE, 1480, 575, 28 * push);
    addBarracks(s, FOE, GATEHOUSES, 14 * push);
    for (const gatehouse of GATEHOUSES) {
      for (const radius of WALL_RINGS) addWalls(s, FOE, wallArc(...gatehouse, radius, 0, 360));
    }
    Sim.addStruct(s, 'castle', FOE, 1290, 410);
    addBarracks(
      s,
      FOE,
      [
        [950, 575],
        [1500, 950],
      ],
      6 * push,
    );
    addBarracks(s, -1, [
      [560, 640],
      [560, 200],
      [700, 1060],
    ]);
    Object.assign(s.players[ME].inv, { castle: 1, barracks: 2 });
    return s;
  },
  step(s, dt, push) {
    lendTheHammer(s);
    const crate = s.drops.find((drop) => drop.k === 'siege');
    tellStory(s, crate);
    if (crate) fetchTheHammer(s, push, crate);
    marchWithTheHammer(s, push, crate);
    for (const helper of HELPERS) sendHelper(s, helper);
    const taken = GATEHOUSES.filter((gatehouse) => weOwnBuildingAt(s, gatehouse)).length;
    if (taken > 0) speakOnce(s, 'one', 'mason', 'That is one door. I can hear you swearing.', 'glad');
    if (taken === GATEHOUSES.length) endMission(s, true);
    else if (s.day >= DEADLINE) endMission(s, false, 'Monday. The Mason has put up shelves, and may stay.');
  },
  goal: (s) => {
    const left = DEADLINE - s.t / DAY;
    const taken = GATEHOUSES.filter((gatehouse) => weOwnBuildingAt(s, gatehouse)).length;
    return {
      text: Sim.sieging(s, ME)
        ? `Break in, now! ${taken} of 3 gatehouses`
        : `Free the Mason: ${taken} of 3 gatehouses`,
      k: taken / 3,
      foe: 1 - left / DEADLINE,
      foeText: `The key goes in ${daysLeft(left)}`,
    };
  },
  marks: (s) => [
    ...GATEHOUSES.filter((gatehouse) => !weOwnBuildingAt(s, gatehouse)).map((gatehouse) => ({
      at: gatehouse,
      r: 50,
    })),
    ...nameTags(s, GATEHOUSES, 'Gatehouse', 48),
  ],
  won: ['mason', 'You took your time. I put up a shelf.', 'glad'],
};

/** Whichever of you is there first, the hammer is for you: a friend who has it shares it with the player. */
function lendTheHammer(s: MissionWar) {
  const player = s.players[ME];
  for (const { o } of HELPERS) {
    if (Sim.sieging(s, o)) player.siege = Math.max(player.siege || 0, s.players[o].siege!); // they have one, so it is there
  }
}

/** What is said about the hammer, and as Monday comes nearer. Times are in seconds. */
function tellStory(s: MissionWar<'hammer'>, crate: Drop | undefined) {
  speakOnce(s, 'hello', 'mason', 'I built these locks. I am quite proud of them.');
  if (s.t > 7) speakOnce(s, 'twin', 'bees', 'Of course you are.', 'glad');
  if (crate) speakOnce(s, 'post', 'post', 'One hammer. Express. Stand back.');
  if (Sim.sieging(s, ME)) speakOnce(s, 'mine', 'mason', 'Use both hands!', 'glad');
  if (Sim.sieging(s, FOE)) speakOnce(s, 'hers', 'duchess', 'How does one hold it?', 'glad');
  if (s.day === 2) speakOnce(s, 'draught', 'mason', 'There is a draught in here. I am fixing it.');
  if (s.day === DEADLINE - 1) {
    once(s, 'last', () => announce(s, 'Sunday. They are throwing away the key', FOE, true));
  }
}

/** Shortly before the hammer lands, the Duchess and both friends go for it, once for each. */
function fetchTheHammer(s: MissionWar<'hammer'>, push: number, crate: Drop) {
  const notes = s.mission;
  if (notes.fetch === crate.id || s.t <= crate.at - HEAD_START) return;
  notes.fetch = crate.id;
  pounce(s, FOE, (14 + s.day * 5) * push, crate.x, crate.y, DUCHESS_AT_HOME);
  for (const { o } of HELPERS) pounce(s, o, 6 + s.day * 3, crate.x, crate.y, HELPER_AT_HOME);
}

/**
 * Whenever the Duchess gets the hammer, she marches on the player's base with fresh troops, more of them each day. Once the crate is off the
 * map, whoever waited for it in the west goes along.
 */
function marchWithTheHammer(s: MissionWar<'hammer'>, push: number, crate: Drop | undefined) {
  const notes = s.mission;
  const { siege } = s.players[FOE];
  const target = baseOf(s, ME);
  if (!Sim.sieging(s, FOE) || notes.swing === siege || !target) return;
  notes.swing = siege;
  const firstId = s.next;
  addCrowd(s, FOE, (6 + s.day * 5) * push, ...HAMMER_MARCH_FROM);
  const marching = s.troops.filter(
    (troop) =>
      troop.o === FOE &&
      (troop.id >= firstId || (!troop.moving && crate === undefined && troop.x < WEST_OF_THE_GATES)),
  );
  Sim.order(
    s,
    FOE,
    marching.map((troop) => troop.id),
    target.x,
    target.y,
  );
  announce(s, 'The Duchess is coming with the hammer', FOE, true);
}

/** At noon a friend sets off for the nearest of the Duchess's barracks. */
function sendHelper(s: MissionWar<'hammer'>, { o, base, meet }: Helper) {
  const far = (struct: Struct) => lengthOf(struct.x - base[0], struct.y - base[1]);
  raid(
    s,
    () => {
      const [target] = s.structs
        .filter((struct) => struct.o === FOE && struct.k === 'barracks' && canHelpAt(s, struct))
        .sort((a, b) => far(a) - far(b));
      return target && { n: 6 + s.day * 4, x: target.x, y: target.y, meet };
    },
    { o },
  );
}

/** Friends leave the gatehouses alone, which all stand in one line, unless the player is at this one with the hammer. */
const canHelpAt = (s: MissionWar, struct: Struct) =>
  struct.x !== GATEHOUSES[0][0] ||
  (Sim.sieging(s, ME) && troopsNear(s, ME, struct.x, struct.y, BESIDE_THE_PLAYER) > PLAYER_IS_THERE);
