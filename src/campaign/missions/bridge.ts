// Before dawn: take both ends of the bridge from the Mason, and watch what it was for.
import * as Sim from '../../sim.ts';
import type { MissionWar, Point } from '../../sim/types.ts';
import { end } from '../ending.ts';
import { hyp } from '../geometry.ts';
import { ours } from '../holdings.ts';
import { flood } from '../maps/flooded-river.ts';
import { arc, base, crowd, wall } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { once } from '../notes.ts';
import { raid } from '../scripts/marches.ts';
import { FOE, ME, PAL } from '../seats.ts';
import { say, speak, tell } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { left } from '../wording.ts';

const NEAR: Point = [700, 525];
const FAR: Point = [1015, 525];
const DAWN = 6;
const HER = PAL + 1;
const CROSS = 22;

const AMBUSH: Point[] = [
  [1040, 230],
  [1230, 960],
]; // the Duchess in `bridge`, how many seconds she takes to turn on you, and where her army waits

// The end of `bridge`. The war is won, and for these few seconds you can only watch what you won it for.
function crossing(s: MissionWar<'bridge'>) {
  const M = s.mission;
  const t = s.t - M.turned!;
  tell(s, 'done', 'duchess', 'Both ends! Oh, well done, dear!', 'glad');
  if (t > 4) tell(s, 'late', 'mason', 'Too late, then. Look behind me.');
  if (t > 6.5) {
    once(s, 'army', () => {
      // the boots the bees heard, out of the trees on the far side
      s.players[HER].team = s.players[PAL].team = HER;
      M.tune = 'duchess';
      s.ev.push({ k: 'betray', o: HER, x: (NEAR[0] + FAR[0]) / 2 + 60, y: 420 });
      say(s, 'Her army is crossing your bridge', HER, true);
      AMBUSH.forEach((p, i) => {
        const from = s.next;
        crowd(s, HER, 40, ...p);
        Sim.order(
          s,
          HER,
          s.troops.filter((q) => q.id >= from).map((q) => q.id),
          ...(i ? FAR : NEAR),
        );
      });
    });
  }
  if (t > 10) {
    once(s, 'back', () => {
      // and the twelve she lent you go back to her, where they stand
      const all = s.troops
        .filter((q) => q.o === ME)
        .sort((a, b) => hyp(a.x - FAR[0], a.y - FAR[1]) - hyp(b.x - FAR[0], b.y - FAR[1]) || a.id - b.id);
      for (const q of all.slice(0, Math.min(12, all.length >> 1))) {
        Object.assign(q, { o: HER, moving: false, wp: null, tx: q.x, ty: q.y, run: 0 });
        s.ev.push({ k: 'turn', x: q.x, y: q.y, o: HER });
      }
      speak(s, 'duchess', 'I will have my guard back now, dear.', 'glad');
    });
  }
  if (t > 14) {
    once(s, 'orders', () => {
      speak(s, 'major', 'Orders, I am afraid. Which house is yours?');
      Sim.order(
        s,
        PAL,
        s.troops.filter((q) => q.o === PAL).map((q) => q.id),
        470,
        900,
      );
    });
  } // not that one
  if (t > 18) tell(s, 'house', 'duchess', 'And my house, dear.', 'glad');
  if (t > CROSS) end(s, true);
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
    const s = start(bridgeMission, 1700, 1050, color, seed, push);
    flood(s);
    base(s, PAL, 200, 330, 16);
    base(s, ME, 210, 720, 26);
    base(s, FOE, 1490, 540, 10 * push);
    Sim.addStruct(s, 'barracks', FOE, ...NEAR);
    Sim.addStruct(s, 'castle', FOE, ...FAR);
    for (const [o, x, y] of [
      [-1, 520, 220],
      [-1, 470, 900],
    ]) {
      Sim.addStruct(s, 'barracks', o, x, y);
    }
    wall(s, FOE, arc(...NEAR, 92, 105, 255));
    wall(s, FOE, arc(...FAR, 84, 115, 245));
    crowd(s, FOE, 8 * push, ...NEAR);
    crowd(s, FOE, 11 * push, ...FAR);
    crowd(s, FOE, 3, 955, 105);
    s.players[HER].ai = false;
    return s; // on your side, with nobody on the map: hers are among yours
  },
  step(s, dt, push) {
    if (s.mission.turned) return crossing(s);
    const near = ours(s, NEAR);
    const far = ours(s, FAR);
    tell(s, 'hello', 'major', 'The Major, at your service! Who are we fighting?', 'glad');
    if (s.t > 8) tell(s, 'sorry', 'mason', 'You. Of all people.', 'cross');
    raid(
      s,
      () => ({ n: 9 + s.day * 2, x: s.day ? NEAR[0] : 620, y: s.day ? NEAR[1] : 760, meet: [330, 400] }),
      { o: PAL },
    );
    if (s.t > 16) tell(s, 'pension', 'major', 'Thirty years with the Duchess! Pension any day.', 'glad');
    if (s.t > DAY * 0.7) tell(s, 'wood', 'major', 'We have taken the wood! Was it the wood?', 'glad');
    if (near) tell(s, 'near', 'mason', 'Half a bridge is a pier.', 'cross');
    if (far) tell(s, 'far', 'mason', 'Who left the footbridge standing?', 'cross');
    if (s.t > DAY) tell(s, 'guard', 'magpie', 'Is that her guard? Oh dear.');
    if (s.t > DAY * 1.3) tell(s, 'picnics', 'mason', 'She told me it was for picnics.', 'cross');
    if (s.day === 2) tell(s, 'why', 'mason', 'Ask her who wants to cross it.');
    if (s.day === DAWN - 1) {
      once(s, 'last', () => say(s, 'Saturday. The bridge comes down at dawn', FOE, true));
    }
    raid(s, () => {
      const [x, y] = near ? NEAR : FAR;
      return {
        n: (6 + s.day * 3) * push,
        x,
        y,
        meet: [1230, 540],
        keep:
          near || far
            ? []
            : [
                [...NEAR, 150],
                [...FAR, 150],
              ],
      };
    });
    if (near && far) {
      if (!s.players[HER]) return end(s, true);
      Object.assign(s.mission, { turned: s.t, chat: 1, reply: null });
    } else if (s.day >= DAWN) {
      s.bridges.shift();
      end(s, false, 'Dawn on Sunday. The Mason takes out one stone, and the bridge follows it.');
    }
  },
  goal: (s) => {
    if (s.mission.turned) {
      return {
        text: 'Both ends are yours',
        k: 1,
        foe: (s.t - s.mission.turned) / CROSS,
        foeText: s.mission.said.includes('army') ? 'The Duchess is crossing' : 'It is very quiet',
      };
    }
    const n = +ours(s, NEAR) + +ours(s, FAR);
    const d = DAWN - s.t / DAY;
    return {
      text: `Take both ends of the bridge: ${n} of 2`,
      k: n / 2,
      foe: 1 - d / DAWN,
      foeText: `Bridge falls in ${left(d)}`,
    };
  },
  marks: (s) =>
    s.mission.turned ? [] : [NEAR, FAR].filter((p) => !ours(s, p)).map((p) => ({ at: p, r: 42 })),
  won: ['duchess', 'Once the whole valley is mine, nobody can stay away. Do pack your things, dear.', 'glad'],
  prize: 'First the chair. Then her guard. Somebody did say what comes next.',
};
