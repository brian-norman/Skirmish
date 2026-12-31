// The orchard wall: take the Major's camps before a twin falls.
import * as Sim from '../../sim.ts';
import type { MissionWar, PlayerId, Point, Troop } from '../../sim/types.ts';
import { costumesAt, nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf, weOwnBuildingAt } from '../holdings.ts';
import { wallArc, addBase, addCrowd, addBarracks, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { APIARY, layOrchard, HIVES, PLAYER_LODGE, orchardWall } from '../maps/twins-orchard.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { speakOnce } from '../speech.ts';
import { DAY, hourOf } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

/** The twins, by their seats. */
const MASON = FIRST_PAL;
const BEES = FIRST_PAL + 1;

/** The Mason's base, west of the wall. */
const MASON_HOUSE: Point = [380, 330];

/** The Major's camps, and the direction in degrees in which each has its wall. */
const CAMPS: [x: number, y: number, facing: number][] = [
  [560, 620, 135],
  [1120, 830, 150],
  [1500, 330, 120],
];
/** The hour at which every camp gets fresh troops, and the one at which they set off. */
const MUSTER_HOUR = 9;
const ATTACK_HOUR = 12;
/** With this many troops or more a twin counts as safe. */
const SAFE_TWIN = 40;

export const orchardMission: MissionDefinition<'orchard'> = {
  id: 'orchard',
  push: 1.75,
  star: 'bees',
  from: 'mason',
  foe: 'major',
  pals: ['mason', 'bees'],
  name: 'The orchard wall',
  task: "Take the Major's 3 camps before a twin falls",
  piece: 'tent',
  look: costumesAt(['tent', CAMPS], ['hive', [HIVES[0], HIVES[3]]]),
  quote: "The Major is at my twin's door, and at mine. We are not speaking. Please hurry.",
  how: 'The camps attack the twins at noon, harder every day. A camp you take sends nobody.',
  tip: 'Go early: the camps grow every day. Walk round the wall and hit one with everyone.',
  build(color, seed, push) {
    const s = blankMission(orchardMission, 1700, 1200, color, seed, push);
    layOrchard(s);
    addWalls(s, MASON, orchardWall());
    addBase(s, ME, ...PLAYER_LODGE, 24);
    addBase(s, MASON, ...MASON_HOUSE, 26);
    addBase(s, BEES, ...APIARY, 26);
    addBarracks(s, MASON, [[190, 130]], 4);
    addBarracks(s, BEES, [HIVES[0], HIVES[3]], 4);
    for (const [x, y, facing] of CAMPS) {
      Sim.addStruct(s, 'barracks', FOE, x, y);
      Sim.addStruct(s, 'castle', FOE, x + 56, y + 40);
      addCrowd(s, FOE, 26 * push, x, y);
      addWalls(s, FOE, wallArc(x + 20, y + 15, 100, facing - 80, facing + 80));
    }
    addBarracks(s, -1, [
      [640, 1090],
      [130, 640],
    ]);
    Object.assign(s.players[ME].inv, { barracks: 2, strike: 1 });
    return s;
  },
  step(s, dt, push) {
    const camps = CAMPS.filter((camp) => !weOwnBuildingAt(s, camp));
    const taken = CAMPS.length - camps.length;
    tellStory(s, taken);
    musterCamps(s, push, camps);
    attackTwins(s);
    const fallen = [MASON, BEES].find((twin) => !s.players[twin].alive);
    if (taken === CAMPS.length) endMission(s, true);
    else if (fallen) endMission(s, false, `${s.players[fallen].name} has lost their home.`);
  },
  goal: (s) => {
    const taken = CAMPS.filter((camp) => weOwnBuildingAt(s, camp)).length;
    const mason = Sim.troopCount(s, MASON);
    const bees = Sim.troopCount(s, BEES);
    return {
      text: `Take the camps: ${taken} of ${CAMPS.length}`,
      k: taken / CAMPS.length,
      foe: 1 - Math.min(mason, bees, SAFE_TWIN) / SAFE_TWIN,
      foeText: `Holding out: Mason ${mason}, Bees ${bees}`,
    };
  },
  marks: (s) => [
    ...CAMPS.filter((camp) => !weOwnBuildingAt(s, camp)).map(([x, y]) => ({
      at: [x, y] satisfies Point,
      r: 46,
    })),
    ...nameTags(s, CAMPS, 'Camp', 41),
  ],
  won: ['mason', 'The wall can come down.” The Beekeeper nods. “Leave the bit with bees in.', 'glad'],
  prize: 'The Beekeeper joins you. Your troops now train faster.',
};

/** What is said on the way. Times are in seconds. */
function tellStory(s: MissionWar<'orchard'>, taken: number) {
  const wallAt = DAY * 0.6;
  speakOnce(s, 'hello', 'bees', 'The bees say hello to my twin.');
  if (s.t > 6) speakOnce(s, 'back', 'mason', 'Tell the bees I am busy.');
  if (taken > 0) speakOnce(s, 'one', 'mason', 'Tidy work.');
  if (taken > 1) speakOnce(s, 'two', 'bees', 'The bees heard my twin say thank you.', 'glad');
  if (s.day === 2) speakOnce(s, 'lost', 'major', 'Which twin is which?');
  if (s.t > wallAt) speakOnce(s, 'wall', 'mason', 'She ordered that wall. I only built it.');
  if (s.t > wallAt + 5) speakOnce(s, 'wall2', 'bees', 'You could have said no.', 'cross');
}

/** Every camp that the Major still has gets fresh troops in the morning, more of them each day. */
function musterCamps(s: MissionWar<'orchard'>, push: number, camps: typeof CAMPS) {
  const notes = s.mission;
  if (hourOf(s) < MUSTER_HOUR || notes.muster === s.day) return;
  notes.muster = s.day;
  const firstId = s.next;
  for (const [x, y] of camps) addCrowd(s, FOE, (5 + s.day * 4 + s.day * s.day) * push, x, y - 30);
  notes.band = s.troops.filter((troop) => troop.id >= firstId).map((troop) => troop.id);
}

/** At noon the fresh troops set off, each for the nearer twin. */
function attackTwins(s: MissionWar<'orchard'>) {
  const notes = s.mission;
  const { band } = notes;
  if (hourOf(s) < ATTACK_HOUR || !band?.length) return;
  notes.band = [];
  const troops = s.troops.filter((troop) => band.includes(troop.id) && troop.o === FOE);
  sendTo(s, MASON, troops.filter(isNearerMason));
  sendTo(
    s,
    BEES,
    troops.filter((troop) => !isNearerMason(troop)),
  );
}

/** Is this troop nearer to the Mason's base than to the Beekeeper's? */
const isNearerMason = ({ x, y }: Troop) =>
  lengthOf(x - MASON_HOUSE[0], y - MASON_HOUSE[1]) < lengthOf(x - APIARY[0], y - APIARY[1]);

/** Sends some of the Major's troops at a twin's base, if it still stands. */
function sendTo(s: MissionWar, twin: PlayerId, troops: Troop[]) {
  const base = baseOf(s, twin);
  if (!base) return;
  Sim.order(
    s,
    FOE,
    troops.map((troop) => troop.id),
    base.x,
    base.y,
  );
}
