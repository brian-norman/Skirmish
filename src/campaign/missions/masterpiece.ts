// The masterpiece: take the Duchess's palace, with every friend there is.
import * as Sim from '../../sim.ts';
import { ally, atan2, cos, sin } from '../../sim.ts';
import type { MissionWar, PlayerId, Point, State, Struct } from '../../sim/types.ts';
import { costumesAt, nameTags } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { lengthOf, FULL_CIRCLE } from '../geometry.ts';
import { troopsNear, baseOf } from '../holdings.ts';
import { grove, smoothShore } from '../maps/landscape.ts';
import { wallArc, addBase, addCrowd, addBarracks, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { dropCrate } from '../scripts/crates.ts';
import { flock } from '../scripts/flock.ts';
import { raid } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speak, speakOnce } from '../speech.ts';
import { DAY, hourOf } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** The friends, by their seats. */
const MAGPIE = FIRST_PAL;
const MASON = FIRST_PAL + 1;
const BEES = FIRST_PAL + 2;
const MAJOR = FIRST_PAL + 3;
const POSTMASTER = FIRST_PAL + 4;

/** The Duchess's base. */
const PALACE: Point = [1480, 540];
/** The day on which the weak joint in her walls gives: Friday, as 0 is Monday. */
const JOINT_GIVES_DAY = 4;
/** From this day on, Thursday, her guard marches on the player every morning. */
const GUARD_FROM_DAY = 3;
/** The day on which the gap is mended: Sunday. */
const DEADLINE = 6;

/** How far her castles, her barracks and the inner wall are from the middle of the palace, and a distance that has all of them inside. */
const COURT_RADIUS = 184;
const INNER_WALL_RADIUS = 236;
const PALACE_GROUNDS = 260;
/** Whoever is this near to the middle is indoors. */
const PALACE_ROOMS = 128;
/** Friends go for the palace itself only beside the player: with more than this many of the player's troops this near to it. */
const PLAYER_IS_THERE = 8;
const BESIDE_THE_PLAYER = 560;

/** The weak joint: from which direction to which, in degrees, and how far out it goes. That is the side of the player's base. */
const JOINT_FROM = 145;
const JOINT_TO = 172;
const JOINT_REACHES = 245;

/** Where her marches gather, outside the walls. */
const DUCHESS_MEETS: Point = [PALACE[0] - 290, PALACE[1] + 90];
/** Where the Major turns up, at the western edge, and where the Major waits until the player is at the palace. */
const MAJOR_FROM: Point = [110, 760];
const MAJOR_WAITS: Point = [800, 860];
/** Where the daily wagon comes down. */
const WAGON_PLACE: Point = [860, 880];

export const masterpieceMission: MissionDefinition<'masterpiece'> = {
  id: 'masterpiece',
  push: 1.9,
  star: 'duchess',
  from: 'mason',
  foe: 'duchess',
  pals: ['magpie', 'mason', 'bees', 'major', 'post'],
  name: 'The masterpiece',
  task: "Take the Duchess's palace before Sunday",
  piece: 'palace',
  look: costumesAt(['palace', [PALACE]]),
  quote: 'I built it. She never paid. So I left one weak joint. It gives on Friday.',
  how: 'Your friends march at noon: march with them. From Thursday her guard calls every morning. On Sunday the wall is mended.',
  tip: 'Meet her guard at home each morning. Then go for the palace with a full army, at noon.',
  build(color, seed, push) {
    const s = blankMission(masterpieceMission, 2100, 1350, color, seed, push);
    s.nextDrop = DAY * 0.8;
    s.players[FOE].pace! *= 1.6;
    s.crown = FOE;
    s.lakes = [
      [
        ...smoothShore([
          [1880, -60],
          [1880, 130],
          [1826, 290],
          [1880, 420],
          [1812, 560],
          [1880, 700],
          [1810, 840],
          [1730, 960],
          [1580, 1000],
          [1450, 1090],
          [1395, 1200],
          [1430, 1300],
          [1420, 1410],
        ]),
        [2500, 1800],
        [2500, -400],
      ],
    ]; // the sea behind the palace
    s.hills = [
      [...PALACE, 255],
      [1060, 850, 105],
    ];
    s.woods = [...grove(1130, 300, 60), ...grove(1330, 900, 50), ...grove(440, 640, 45)];
    addBase(s, ME, 240, 1080, 20);
    addBase(s, FOE, ...PALACE, 34 * push);
    addBase(s, MAGPIE, 700, 1190, 12);
    addBase(s, MASON, 240, 430, 14);
    addBase(s, BEES, 660, 180, 14);
    addBase(s, POSTMASTER, 690, 720, 12);
    fortifyPalace(s, push);
    addOutpost(s, push, [960, 520], 180);
    addOutpost(s, push, [1610, 900], 135);
    addBarracks(s, -1, [
      [420, 860],
      [470, 1230],
      [620, 460],
      [960, 1010],
    ]);
    Object.assign(s.players[ME].inv, { castle: 1, strike: 1 });
    return s;
  },
  step(s, dt, push) {
    const isPlayerThere = troopsNear(s, ME, ...PALACE, BESIDE_THE_PLAYER) > PLAYER_IS_THERE;
    tellStory(s);
    bringTheMajor(s);
    if (s.n % 30 === 0 && hourOf(s) >= 12 && hourOf(s) < 13) {
      sendTheMajor(s, isPlayerThere ? PALACE : MAJOR_WAITS);
    }
    deliverWagon(s);
    if (s.day >= JOINT_GIVES_DAY) once(s, 'joint', () => openWeakJoint(s));
    if (s.day >= GUARD_FROM_DAY && hourOf(s) >= 5 && s.mission.guard !== s.day) marchTheGuard(s, push);
    inviteGuests(s, push);
    sendEarlyParty(s, push);
    for (const friend of [MASON, BEES, POSTMASTER]) sendFriend(s, friend, isPlayerThere);
    flock(s, 1, { o: MAGPIE, from: 1 });
    if (s.day === DEADLINE - 1) {
      once(s, 'last', () => announce(s, 'Saturday. The builders come tomorrow', FOE, true));
    }
    // It is won by taking her last base, and that the simulation notices by itself
    if (s.day >= DEADLINE) {
      endMission(s, false, 'Sunday. The gap is bricked up, and everybody is sent home without cake.');
    }
  },
  goal: (s) => {
    const untilJoint = JOINT_GIVES_DAY - s.t / DAY;
    const untilMended = DEADLINE - s.t / DAY;
    return {
      text: "Take the Duchess's palace",
      k: s.structs.find((struct) => struct.x === PALACE[0] && struct.y === PALACE[1])?.cap || 0,
      foe: 1 - untilMended / DEADLINE,
      foeText:
        untilJoint > 0
          ? `The weak joint gives in ${daysLeft(untilJoint)}`
          : `The gap is mended in ${daysLeft(untilMended)}`,
    };
  },
  marks: (s) => nameTags(s, [PALACE], 'Palace', 52),
  won: ['duchess', 'I only wanted everyone to visit. You were the only one who ever did, dear.'],
  prize: 'Nobody says anything. Then the Magpie turns out a pocket, and there are the stamps.',
};

// ---- the map ---------------------------------------------------------------------------

/** The place so far from the middle of the palace, in a direction in degrees: 0 is east, 90 is south. */
const aroundPalace = (degrees: number, distance: number): Point => [
  Math.round(PALACE[0] + cos((degrees * FULL_CIRCLE) / 360) * distance),
  Math.round(PALACE[1] + sin((degrees * FULL_CIRCLE) / 360) * distance),
];

/** Three castles, two barracks and a second wall round the Duchess's base. */
function fortifyPalace(s: State, push: number) {
  for (const degrees of [75, 180, 285]) {
    const place = aroundPalace(degrees, COURT_RADIUS);
    Sim.addStruct(s, 'castle', FOE, ...place);
    addCrowd(s, FOE, 8 * push, ...place);
  }
  addBarracks(s, FOE, [aroundPalace(20, COURT_RADIUS), aroundPalace(340, COURT_RADIUS)]);
  addWalls(s, FOE, wallArc(...PALACE, INNER_WALL_RADIUS, 0, 360));
}

/** One of her barracks further out, with a wall on the side it faces, in degrees. */
function addOutpost(s: State, push: number, [x, y]: Point, facing: number) {
  addBarracks(s, FOE, [[x, y]], 10 * push);
  addWalls(s, FOE, wallArc(x, y, 88, facing - 70, facing + 70));
}

// ---- the script ------------------------------------------------------------------------

/** What is said on the way. */
function tellStory(s: MissionWar<'masterpiece'>) {
  const stampsAt = DAY * 2.2;
  speakOnce(s, 'hello', 'duchess', 'Visitors! Do wipe your feet, dears.', 'glad');
  if (s.day === 1) speakOnce(s, 'key', 'magpie', 'I still have a key. Wrong door, though.');
  if (s.t > stampsAt) speakOnce(s, 'stamps', 'magpie', 'About those stamps. They were very shiny.');
  if (s.t > stampsAt + 4) speakOnce(s, 'stamps2', 'duchess', 'You said they had all been posted!', 'cross');
  if (s.t > stampsAt + 8) speakOnce(s, 'stamps3', 'post', 'I should have asked who they were from.');
  if (s.ev.some((event) => event.k === 'mend' && event.o === FOE)) {
    speakOnce(s, 'mend', 'duchess', 'The Mason builds so well. I must pay them.', 'glad');
  }
  if (troopsNear(s, ME, ...PALACE, PALACE_ROOMS) > 5) {
    speakOnce(s, 'inside', 'duchess', 'You might at least have knocked.', 'cross');
  }
}

/** The Major turns up on Wednesday afternoon, with a squad and no base. */
function bringTheMajor(s: MissionWar<'masterpiece'>) {
  if (s.day >= 2 && hourOf(s) > 14) {
    once(s, 'major', () => {
      addCrowd(s, MAJOR, 18, ...MAJOR_FROM);
      speak(s, 'major', 'Reinforcements! Is this the palace?', 'glad');
    });
  }
  if (s.day >= 3) speakOnce(s, 'right', 'duchess', 'Major! For once, the right house.', 'cross');
}

/** Sends whoever of the Major's squad is idle to a place. */
function sendTheMajor(s: MissionWar<'masterpiece'>, place: Point) {
  const squad = s.troops.filter((troop) => troop.o === MAJOR && !troop.moving);
  Sim.order(
    s,
    MAJOR,
    squad.map((troop) => troop.id),
    ...place,
  );
}

/** Every morning but the first the Postmaster sends a wagon. */
function deliverWagon(s: MissionWar<'masterpiece'>) {
  if (!s.day || hourOf(s) <= 5) return;
  once(s, 'parcel' + s.day, () => {
    dropCrate(s, 'wagon', WAGON_PLACE);
    speakOnce(s, 'parcel', 'post', 'One wagon a day. No signature needed.', 'glad');
  });
}

/** Is this place in one of the palace walls where they give? */
export function isInWeakJoint(x: number, y: number) {
  const distance = lengthOf(x - PALACE[0], y - PALACE[1]);
  const degrees = (atan2(y - PALACE[1], x - PALACE[0]) / FULL_CIRCLE) * 360;
  return distance < JOINT_REACHES && degrees > JOINT_FROM && degrees < JOINT_TO;
}

/** Three pieces of each ring fall, on your side, and nobody can mend them. */
function openWeakJoint(s: MissionWar<'masterpiece'>) {
  const duchess = s.players[FOE];
  duchess.rubble = (duchess.rubble || []).filter(
    ([x1, y1, x2, y2]) => !isInWeakJoint((x1 + x2) / 2, (y1 + y2) / 2),
  );
  const fallen = s.walls.filter(
    (wall) => wall.o === FOE && isInWeakJoint((wall.x1 + wall.x2) / 2, (wall.y1 + wall.y2) / 2),
  );
  s.walls = s.walls.filter((wall) => !fallen.includes(wall));
  for (const wall of fallen) {
    s.ev.push({ k: 'break', x: (wall.x1 + wall.x2) / 2, y: (wall.y1 + wall.y2) / 2, o: FOE });
  }
  speak(s, 'mason', 'There. The weak joint.', 'glad');
  announce(s, 'A gap opens in the palace walls', ME, true);
}

/** From Thursday her guard marches on you every morning, more of them each time, so the war cannot be sat out. */
function marchTheGuard(s: MissionWar<'masterpiece'>, push: number) {
  s.mission.guard = s.day;
  const daysBefore = s.day - GUARD_FROM_DAY;
  const firstId = s.next;
  const target = baseOf(s, ME);
  addCrowd(s, FOE, (8 + daysBefore * 14 + daysBefore * daysBefore * 4) * push, ...DUCHESS_MEETS);
  if (target) {
    const guard = s.troops.filter((troop) => troop.id >= firstId && troop.o === FOE);
    Sim.order(
      s,
      FOE,
      guard.map((troop) => troop.id),
      target.x,
      target.y,
    );
  }
  announce(s, 'The palace guard marches on your base', FOE, s.day === GUARD_FROM_DAY);
}

/** And every dawn she has more people in, so that waiting costs something too. */
function inviteGuests(s: MissionWar<'masterpiece'>, push: number) {
  if (!s.day || hourOf(s) < 4) return;
  once(s, 'guests' + s.day, () => {
    addCrowd(s, FOE, (12 + s.day * 4) * push, ...PALACE);
    speakOnce(s, 'guests', 'duchess', 'I have invited some guests of my own.', 'glad');
  });
}

/** How far a building is from the middle of the palace. */
const distanceToPalace = (struct: Struct) => lengthOf(struct.x - PALACE[0], struct.y - PALACE[1]);

/** She sends a party out early, for whatever the player's side has nearest to the palace. */
function sendEarlyParty(s: MissionWar<'masterpiece'>, push: number) {
  raid(
    s,
    () => {
      const [target] = s.structs
        .filter((struct) => ally(s, struct.o, ME))
        .sort((a, b) => distanceToPalace(a) - distanceToPalace(b) || a.id - b.id);
      return (
        target &&
        s.day > 0 && {
          n: Math.min(40, 8 + s.day * 4) * push,
          x: target.x,
          y: target.y,
          meet: DUCHESS_MEETS,
          home: 34,
        }
      );
    },
    { at: 5, go: 8 },
  );
}

/** Your friends set off at noon, for whatever of hers is nearest them, though not for the palace while the player is elsewhere. */
function sendFriend(s: MissionWar<'masterpiece'>, friend: PlayerId, isPlayerThere: boolean) {
  raid(
    s,
    () => {
      const home = baseOf(s, friend);
      if (!home || s.day < 1) return undefined;
      const far = (struct: Struct) => lengthOf(struct.x - home.x, struct.y - home.y);
      const [target] = s.structs
        .filter((struct) => struct.o === FOE && (isPlayerThere || distanceToPalace(struct) > PALACE_GROUNDS))
        .sort((a, b) => far(a) - far(b) || a.id - b.id);
      return (
        target && {
          n: 10 + Math.min(4, s.day) * 3,
          x: target.x,
          y: target.y,
          meet: [home.x + (PALACE[0] - home.x) * 0.3, home.y + (PALACE[1] - home.y) * 0.3],
          home: 6,
        }
      );
    },
    { o: friend },
  );
}
