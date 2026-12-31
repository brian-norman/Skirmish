// Before dawn: take both ends of the bridge from the Mason, and watch what it was for.
import * as Sim from '../../sim.ts';
import type { MissionWar, Point } from '../../sim/types.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { weOwnBuildingAt } from '../holdings.ts';
import { layFloodedRiver } from '../maps/flooded-river.ts';
import { wallArc, addBase, addCrowd, addWalls } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { raid } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speak, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** The end of the bridge on the player's side. */
const NEAR_END: Point = [700, 525];
/** The end on the Mason's side. */
const FAR_END: Point = [1015, 525];
/** The day on which the bridge comes down: Sunday, as 0 is Monday. */
const DEADLINE = 6;
/** The Duchess's number. She is the second friend here, until she no longer is. */
const DUCHESS = FIRST_PAL + 1;
/** How many seconds the last scene takes, in which she turns on the player. */
const CROSSING_SECONDS = 22;

/** Where her army waits, one part for each end of the bridge. */
const AMBUSH_SPOTS: Point[] = [
  [1040, 230],
  [1230, 960],
];

/** The end of `bridge`. The war is won, and for these few seconds you can only watch what you won it for. */
function crossing(s: MissionWar<'bridge'>) {
  const M = s.mission;
  const t = s.t - M.turned!;
  speakOnce(s, 'done', 'duchess', 'Both ends! Oh, well done, dear!', 'glad');
  if (t > 4) speakOnce(s, 'late', 'mason', 'Too late, then. Look behind me.');
  if (t > 6.5) {
    once(s, 'army', () => {
      // the boots the bees heard, out of the trees on the far side
      s.players[DUCHESS].team = s.players[FIRST_PAL].team = DUCHESS;
      M.tune = 'duchess';
      s.ev.push({ k: 'betray', o: DUCHESS, x: (NEAR_END[0] + FAR_END[0]) / 2 + 60, y: 420 });
      announce(s, 'Her army is crossing your bridge', DUCHESS, true);
      AMBUSH_SPOTS.forEach((p, i) => {
        const from = s.next;
        addCrowd(s, DUCHESS, 40, ...p);
        Sim.order(
          s,
          DUCHESS,
          s.troops.filter((q) => q.id >= from).map((q) => q.id),
          ...(i ? FAR_END : NEAR_END),
        );
      });
    });
  }
  if (t > 10) {
    once(s, 'back', () => {
      // and the twelve she lent you go back to her, where they stand
      const all = s.troops
        .filter((q) => q.o === ME)
        .sort(
          (a, b) =>
            lengthOf(a.x - FAR_END[0], a.y - FAR_END[1]) - lengthOf(b.x - FAR_END[0], b.y - FAR_END[1]) ||
            a.id - b.id,
        );
      for (const q of all.slice(0, Math.min(12, all.length >> 1))) {
        Object.assign(q, { o: DUCHESS, moving: false, wp: null, tx: q.x, ty: q.y, run: 0 });
        s.ev.push({ k: 'turn', x: q.x, y: q.y, o: DUCHESS });
      }
      speak(s, 'duchess', 'I will have my guard back now, dear.', 'glad');
    });
  }
  if (t > 14) {
    once(s, 'orders', () => {
      speak(s, 'major', 'Orders, I am afraid. Which house is yours?');
      Sim.order(
        s,
        FIRST_PAL,
        s.troops.filter((q) => q.o === FIRST_PAL).map((q) => q.id),
        470,
        900,
      );
    });
  } // not that one
  if (t > 18) speakOnce(s, 'house', 'duchess', 'And my house, dear.', 'glad');
  if (t > CROSSING_SECONDS) endMission(s, true);
}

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
    addBase(s, FIRST_PAL, 200, 330, 16);
    addBase(s, ME, 210, 720, 26);
    addBase(s, FOE, 1490, 540, 10 * push);
    Sim.addStruct(s, 'barracks', FOE, ...NEAR_END);
    Sim.addStruct(s, 'castle', FOE, ...FAR_END);
    for (const [o, x, y] of [
      [-1, 520, 220],
      [-1, 470, 900],
    ]) {
      Sim.addStruct(s, 'barracks', o, x, y);
    }
    addWalls(s, FOE, wallArc(...NEAR_END, 92, 105, 255));
    addWalls(s, FOE, wallArc(...FAR_END, 84, 115, 245));
    addCrowd(s, FOE, 8 * push, ...NEAR_END);
    addCrowd(s, FOE, 11 * push, ...FAR_END);
    addCrowd(s, FOE, 3, 955, 105);
    s.players[DUCHESS].ai = false;
    return s; // on your side, with nobody on the map: hers are among yours
  },
  step(s, dt, push) {
    if (s.mission.turned) return crossing(s);
    const near = weOwnBuildingAt(s, NEAR_END);
    const far = weOwnBuildingAt(s, FAR_END);
    speakOnce(s, 'hello', 'major', 'The Major, at your service! Who are we fighting?', 'glad');
    if (s.t > 8) speakOnce(s, 'sorry', 'mason', 'You. Of all people.', 'cross');
    raid(
      s,
      () => ({
        n: 9 + s.day * 2,
        x: s.day ? NEAR_END[0] : 620,
        y: s.day ? NEAR_END[1] : 760,
        meet: [330, 400],
      }),
      { o: FIRST_PAL },
    );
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
    raid(s, () => {
      const [x, y] = near ? NEAR_END : FAR_END;
      return {
        n: (6 + s.day * 3) * push,
        x,
        y,
        meet: [1230, 540],
        keep:
          near || far
            ? []
            : [
                [...NEAR_END, 150],
                [...FAR_END, 150],
              ],
      };
    });
    if (near && far) {
      if (!s.players[DUCHESS]) return endMission(s, true);
      Object.assign(s.mission, { turned: s.t, chat: 1, reply: null });
    } else if (s.day >= DEADLINE) {
      s.bridges.shift();
      endMission(s, false, 'Dawn on Sunday. The Mason takes out one stone, and the bridge follows it.');
    }
  },
  goal: (s) => {
    if (s.mission.turned) {
      return {
        text: 'Both ends are yours',
        k: 1,
        foe: (s.t - s.mission.turned) / CROSSING_SECONDS,
        foeText: s.mission.said.includes('army') ? 'The Duchess is crossing' : 'It is very quiet',
      };
    }
    const n = +weOwnBuildingAt(s, NEAR_END) + +weOwnBuildingAt(s, FAR_END);
    const d = DEADLINE - s.t / DAY;
    return {
      text: `Take both ends of the bridge: ${n} of 2`,
      k: n / 2,
      foe: 1 - d / DEADLINE,
      foeText: `Bridge falls in ${daysLeft(d)}`,
    };
  },
  marks: (s) =>
    s.mission.turned
      ? []
      : [NEAR_END, FAR_END].filter((p) => !weOwnBuildingAt(s, p)).map((p) => ({ at: p, r: 42 })),
  won: ['duchess', 'Once the whole valley is mine, nobody can stay away. Do pack your things, dear.', 'glad'],
  prize: 'First the chair. Then her guard. Somebody did say what comes next.',
};
