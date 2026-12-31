// Before dawn: take both ends of the bridge from the Mason, and watch what it was for.
import * as Sim from '../../sim.ts';
import type { MissionWar, PlayerId, Point, State } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { weOwnBuildingAt } from '../holdings.ts';
import { layFloodedRiver } from '../maps/flooded-river.ts';
import { wallArc, addBarracks, addBase, addCrowd, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { raid } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speak, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { Goal, March, MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** The end of the bridge on the player's side. */
const NEAR_END: Point = [700, 525];
/** The end on the Mason's side. */
const FAR_END: Point = [1015, 525];
/** The day on which the bridge comes down: Sunday, as 0 is Monday. */
const DEADLINE = 6;

/** The Major, a friend until the last scene. */
const MAJOR = FIRST_PAL;
/** The Duchess's number. She is the second friend here, until she no longer is. */
const DUCHESS = FIRST_PAL + 1;

const MAJOR_BASE: Point = [200, 330];
const PLAYER_BASE: Point = [210, 720];
const MASON_BASE: Point = [1490, 540];
/** Two grey barracks on the player's side of the river. */
const NORTH_BARRACKS: Point = [520, 220];
const SOUTH_BARRACKS: Point = [470, 900];
/** The far end of the old footbridge up north, and how many of the Mason's stand there. */
const FOOTBRIDGE_END: Point = [955, 105];
const FOOTBRIDGE_GUARDS = 3;

/** Where the Mason's marches gather. */
const MASON_MEETS: Point = [1230, 540];
/** The Mason's troops this near to an end stay there while neither is lost, in map units. */
const GUARDS_STAY_WITHIN = 150;
/** Where the Major's marches gather. */
const MAJOR_MEETS: Point = [330, 400];
/** The wood he takes on the first day. */
const MAJORS_WOOD: Point = [620, 760];

/** How many seconds the last scene takes, in which she turns on the player. */
const CROSSING_SECONDS = 22;
/** Where her army waits, one part for each end of the bridge, and how many are in each. */
const AMBUSH_SPOTS: Point[] = [
  [1040, 230],
  [1230, 960],
];
const AMBUSH_TROOPS = 40;
/** Where the camera turns as they come: over the bridge. */
const CROSSING_VIEW: Point = [(NEAR_END[0] + FAR_END[0]) / 2 + 60, 420];
/** How many troops she lent the player. */
const LENT_GUARDS = 12;

export const bridgeMission: MissionDefinition<'bridge'> = {
  id: 'bridge',
  push: 1.1,
  from: 'duchess',
  foe: 'mason',
  pals: ['major', 'duchess'],
  name: 'Before dawn',
  task: 'Take both ends of the bridge before Sunday',
  quote: 'The Mason wants our bridge down, dear! Take my Major, and twelve of my own guard.',
  how: 'Hold both ends at the same time. There is an old footbridge up north. Nobody can wade the flood.',
  tip: 'Gather a big party for each end. Leave guards behind on the first.',
  build(color, seed, push) {
    const s = blankMission(bridgeMission, 1700, 1050, color, seed, push);
    layFloodedRiver(s);
    addBase(s, MAJOR, ...MAJOR_BASE, 16);
    addBase(s, ME, ...PLAYER_BASE, 26);
    addBase(s, FOE, ...MASON_BASE, 10 * push);
    addBridgeheads(s, push);
    addCrowd(s, FOE, FOOTBRIDGE_GUARDS, ...FOOTBRIDGE_END);
    s.players[DUCHESS].ai = false; // on your side, with nobody on the map: hers are among yours
    return s;
  },
  step(s, dt, push) {
    if (s.mission.turned) return crossing(s, s.t - s.mission.turned);
    const near = weOwnBuildingAt(s, NEAR_END);
    const far = weOwnBuildingAt(s, FAR_END);
    greetTheFoe(s);
    raid(s, () => majorsMarch(s), { o: MAJOR });
    tellTheStory(s, near, far);
    raid(s, () => masonsMarch(s, push, near, far));
    if (near && far) {
      // A war without the Duchess in it, which only a saved one can be, has no last scene.
      if (!s.players[DUCHESS]) return endMission(s, true);
      Object.assign(s.mission, { turned: s.t, chat: 1, reply: null });
    } else if (s.day >= DEADLINE) {
      s.bridges.shift();
      endMission(s, false, 'Dawn on Sunday. The Mason takes out one stone, and the bridge follows it.');
    }
  },
  goal(s) {
    if (s.mission.turned) return crossingGoal(s, s.t - s.mission.turned);
    const endsHeld = +weOwnBuildingAt(s, NEAR_END) + +weOwnBuildingAt(s, FAR_END);
    const daysToGo = DEADLINE - s.t / DAY;
    return {
      text: `Take both ends of the bridge: ${endsHeld} of 2`,
      k: endsHeld / 2,
      foe: 1 - daysToGo / DEADLINE,
      foeText: `Bridge falls in ${daysLeft(daysToGo)}`,
    };
  },
  marks(s) {
    if (s.mission.turned) return [];
    return [NEAR_END, FAR_END].filter((end) => !weOwnBuildingAt(s, end)).map((end) => ({ at: end, r: 42 }));
  },
  won: ['duchess', 'Once the whole valley is mine, nobody can stay away. Do pack your things, dear.', 'glad'],
  prize: 'First the chair. Then her guard. Somebody did say what comes next.',
};

// ---- taking the bridge ---------------------------------------------------------------

/** Puts down what stands at both ends of the bridge, with walls to the west and the Mason's guards, and the grey barracks. */
function addBridgeheads(s: State, push: number) {
  addBarracks(s, FOE, [NEAR_END]);
  Sim.addStruct(s, 'castle', FOE, ...FAR_END);
  addBarracks(s, Sim.NOBODY, [NORTH_BARRACKS, SOUTH_BARRACKS]);
  addWalls(s, FOE, wallArc(...NEAR_END, 92, 105, 255));
  addWalls(s, FOE, wallArc(...FAR_END, 84, 115, 245));
  addCrowd(s, FOE, 8 * push, ...NEAR_END);
  addCrowd(s, FOE, 11 * push, ...FAR_END);
}

/** The Major reports for duty, and the Mason sees who is coming. */
function greetTheFoe(s: MissionWar<'bridge'>) {
  speakOnce(s, 'hello', 'major', 'The Major, at your service! Who are we fighting?', 'glad');
  if (s.t > 8) speakOnce(s, 'sorry', 'mason', 'You. Of all people.', 'cross');
}

/** What is said until both ends are taken. `near` and `far` say whether the player's side has that end. */
function tellTheStory(s: MissionWar<'bridge'>, near: boolean, far: boolean) {
  if (s.t > 16) speakOnce(s, 'pension', 'major', 'Thirty years with the Duchess! Pension any day.', 'glad');
  if (s.t > DAY * 0.7) speakOnce(s, 'wood', 'major', 'We have taken the wood! Was it the wood?', 'glad');
  if (near) speakOnce(s, 'near', 'mason', 'Half a bridge is a pier.', 'cross');
  if (far) speakOnce(s, 'far', 'mason', 'Who left the footbridge standing?', 'cross');
  if (s.t > DAY) speakOnce(s, 'guard', 'magpie', 'Is that her guard? Oh dear.');
  if (s.t > DAY * 1.3) speakOnce(s, 'picnics', 'mason', 'She told me it was for picnics.', 'cross');
  if (s.day === 2) speakOnce(s, 'why', 'mason', 'Ask her who wants to cross it.');
  if (s.day === DEADLINE - 1) {
    once(s, 'last', () => announce(s, 'Saturday. The bridge comes down at dawn', FOE, true));
  }
}

/** The Major's march of the day: into a wood on the first, and to the near end from then on. */
function majorsMarch(s: MissionWar<'bridge'>): March {
  const [x, y] = s.day ? NEAR_END : MAJORS_WOOD;
  return { n: 9 + s.day * 2, x, y, meet: MAJOR_MEETS };
}

/** The Mason's march of the day: to an end that is lost, the near one first. While none is, the guards at both stay where they are. */
function masonsMarch(s: MissionWar<'bridge'>, push: number, near: boolean, far: boolean): March {
  const [x, y] = near ? NEAR_END : FAR_END;
  const isAnyLost = near || far;
  return {
    n: (6 + s.day * 3) * push,
    x,
    y,
    meet: MASON_MEETS,
    keep: isAnyLost
      ? []
      : [
          [...NEAR_END, GUARDS_STAY_WITHIN],
          [...FAR_END, GUARDS_STAY_WITHIN],
        ],
  };
}

// ---- the last scene ------------------------------------------------------------------

/**
 * The end of `bridge`. The war is won, and for these few seconds you can only watch what you won it for. `seconds` is how long the scene has
 * been going.
 */
function crossing(s: MissionWar<'bridge'>, seconds: number) {
  speakOnce(s, 'done', 'duchess', 'Both ends! Oh, well done, dear!', 'glad');
  if (seconds > 4) speakOnce(s, 'late', 'mason', 'Too late, then. Look behind me.');
  if (seconds > 6.5) once(s, 'army', () => sendHerArmy(s));
  if (seconds > 10) once(s, 'back', () => takeGuardsBack(s));
  if (seconds > 14) once(s, 'orders', () => sendTheMajor(s));
  if (seconds > 18) speakOnce(s, 'house', 'duchess', 'And my house, dear.', 'glad');
  if (seconds > CROSSING_SECONDS) endMission(s, true);
}

/** The Duchess and the Major change sides, and the boots the bees heard come out of the trees on the far side. */
function sendHerArmy(s: MissionWar<'bridge'>) {
  s.players[MAJOR].team = DUCHESS;
  s.players[DUCHESS].team = DUCHESS;
  s.mission.tune = 'duchess';
  s.ev.push({ k: 'betray', o: DUCHESS, x: CROSSING_VIEW[0], y: CROSSING_VIEW[1] });
  announce(s, 'Her army is crossing your bridge', DUCHESS, true);
  AMBUSH_SPOTS.forEach((spot, i) => {
    const firstId = s.next;
    addCrowd(s, DUCHESS, AMBUSH_TROOPS, ...spot);
    const ids = s.troops.filter((troop) => troop.id >= firstId).map((troop) => troop.id);
    Sim.order(s, DUCHESS, ids, ...(i ? FAR_END : NEAR_END));
  });
}

/** The twelve she lent you go back to her, where they stand: those nearest to the far end, and no more than half of what you have. */
function takeGuardsBack(s: MissionWar<'bridge'>) {
  const fromFarEnd = (place: { x: number; y: number }) =>
    lengthOf(place.x - FAR_END[0], place.y - FAR_END[1]);
  const mine = s.troops
    .filter((troop) => troop.o === ME)
    .sort((a, b) => fromFarEnd(a) - fromFarEnd(b) || a.id - b.id);
  for (const troop of mine.slice(0, Math.min(LENT_GUARDS, mine.length >> 1))) {
    Object.assign(troop, { o: DUCHESS, moving: false, wp: null, tx: troop.x, ty: troop.y, run: 0 });
    s.ev.push({ k: 'turn', x: troop.x, y: troop.y, o: DUCHESS });
  }
  speak(s, 'duchess', 'I will have my guard back now, dear.', 'glad');
}

/** The Major comes for your house, and marches to the grey barracks instead. */
function sendTheMajor(s: MissionWar<'bridge'>) {
  speak(s, 'major', 'Orders, I am afraid. Which house is yours?');
  Sim.order(s, MAJOR, troopIdsOf(s, MAJOR), ...SOUTH_BARRACKS);
}

/** Everyone somebody has. */
const troopIdsOf = (s: State, owner: PlayerId) =>
  s.troops.filter((troop) => troop.o === owner).map((troop) => troop.id);

/** What the panel at the top says during the last scene. */
const crossingGoal = (s: MissionWar<'bridge'>, seconds: number): Goal => ({
  text: 'Both ends are yours',
  k: 1,
  foe: seconds / CROSSING_SECONDS,
  foeText: s.mission.said.includes('army') ? 'The Duchess is crossing' : 'It is very quiet',
});
