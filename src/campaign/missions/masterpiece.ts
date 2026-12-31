// The masterpiece: take the Duchess's palace, with every friend there is.
import * as Sim from '../../sim.ts';
import { ally, atan2, cos, sin } from '../../sim.ts';
import type { Point, Struct } from '../../sim/types.ts';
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

/** The Duchess's base. */
const PALACE: Point = [1480, 540];
/** The day on which the weak joint in her walls gives: Friday, as 0 is Monday. */
const JOINT_GIVES_DAY = 4;
/** From this day on, Thursday, her guard marches on the player every morning. */
const GUARD_FROM_DAY = 3;
/** The day on which the gap is mended: Sunday. */
const DEADLINE = 6;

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
    addBase(s, FIRST_PAL, 700, 1190, 12);
    addBase(s, FIRST_PAL + 1, 240, 430, 14);
    addBase(s, FIRST_PAL + 2, 660, 180, 14);
    addBase(s, FIRST_PAL + 4, 690, 720, 12);
    const spot = (a: number, r: number): Point => [
      Math.round(PALACE[0] + cos((a * FULL_CIRCLE) / 360) * r),
      Math.round(PALACE[1] + sin((a * FULL_CIRCLE) / 360) * r),
    ];
    for (const a of [75, 180, 285]) {
      Sim.addStruct(s, 'castle', FOE, ...spot(a, 184));
      addCrowd(s, FOE, 8 * push, ...spot(a, 184));
    }
    addBarracks(s, FOE, [spot(20, 184), spot(340, 184)]);
    addWalls(s, FOE, wallArc(...PALACE, 236, 0, 360));
    for (const [x, y, a] of [
      [960, 520, 180],
      [1610, 900, 135],
    ]) {
      addBarracks(s, FOE, [[x, y]], 10 * push);
      addWalls(s, FOE, wallArc(x, y, 88, a - 70, a + 70));
    }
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
    const M = s.mission;
    const OLD = FIRST_PAL + 3;
    const at = (b: Struct) => lengthOf(b.x - PALACE[0], b.y - PALACE[1]);
    const charge =
      s.troops.reduce((n, t) => n + +(t.o === ME && lengthOf(t.x - PALACE[0], t.y - PALACE[1]) < 560), 0) > 8; // friends go for the palace itself only beside you
    speakOnce(s, 'hello', 'duchess', 'Visitors! Do wipe your feet, dears.', 'glad');
    if (s.day === 1) speakOnce(s, 'key', 'magpie', 'I still have a key. Wrong door, though.');
    if (s.t > DAY * 2.2) speakOnce(s, 'stamps', 'magpie', 'About those stamps. They were very shiny.');
    if (s.t > DAY * 2.2 + 4) {
      speakOnce(s, 'stamps2', 'duchess', 'You said they had all been posted!', 'cross');
    }
    if (s.t > DAY * 2.2 + 8) speakOnce(s, 'stamps3', 'post', 'I should have asked who they were from.');
    if (s.ev.some((e) => e.k === 'mend' && e.o === FOE)) {
      speakOnce(s, 'mend', 'duchess', 'The Mason builds so well. I must pay them.', 'glad');
    }
    if (troopsNear(s, ME, ...PALACE, 128) > 5) {
      speakOnce(s, 'inside', 'duchess', 'You might at least have knocked.', 'cross');
    }
    if (s.day >= 2 && hourOf(s) > 14) {
      once(s, 'major', () => {
        addCrowd(s, OLD, 18, 110, 760);
        speak(s, 'major', 'Reinforcements! Is this the palace?', 'glad');
      });
    }
    if (s.day >= 3) speakOnce(s, 'right', 'duchess', 'Major! For once, the right house.', 'cross');
    if (s.n % 30 === 0 && hourOf(s) >= 12 && hourOf(s) < 13) {
      Sim.order(
        s,
        OLD,
        s.troops.filter((t) => t.o === OLD && !t.moving).map((t) => t.id),
        ...(charge ? PALACE : ([800, 860] satisfies Point)),
      );
    }
    if (s.day && hourOf(s) > 5) {
      once(s, 'parcel' + s.day, () => {
        dropCrate(s, 'wagon', [860, 880]);
        speakOnce(s, 'parcel', 'post', 'One wagon a day. No signature needed.', 'glad');
      });
    }
    if (s.day >= JOINT_GIVES_DAY) {
      once(s, 'joint', () => {
        // three pieces of each ring, on your side, and nobody can mend them
        const weak = (x: number, y: number) => {
          const d = lengthOf(x - PALACE[0], y - PALACE[1]);
          const a = (atan2(y - PALACE[1], x - PALACE[0]) / FULL_CIRCLE) * 360;
          return d < 245 && a > 145 && a < 172;
        };
        s.players[FOE].rubble = (s.players[FOE].rubble || []).filter(
          ([a, b, c, d]) => !weak((a + c) / 2, (b + d) / 2),
        );
        const gone = s.walls.filter((w) => w.o === FOE && weak((w.x1 + w.x2) / 2, (w.y1 + w.y2) / 2));
        s.walls = s.walls.filter((w) => !gone.includes(w));
        for (const w of gone) s.ev.push({ k: 'break', x: (w.x1 + w.x2) / 2, y: (w.y1 + w.y2) / 2, o: FOE });
        speak(s, 'mason', 'There. The weak joint.', 'glad');
        announce(s, 'A gap opens in the palace walls', ME, true);
      });
    }
    // From Thursday her guard marches on you every morning, more of them each time, so the war cannot be sat out
    if (s.day >= GUARD_FROM_DAY && hourOf(s) >= 5 && M.guard !== s.day) {
      M.guard = s.day;
      const from = s.next;
      const h = baseOf(s, ME);
      addCrowd(
        s,
        FOE,
        (8 + (s.day - GUARD_FROM_DAY) * 14 + (s.day - GUARD_FROM_DAY) * (s.day - GUARD_FROM_DAY) * 4) * push,
        PALACE[0] - 290,
        PALACE[1] + 90,
      );
      if (h) {
        Sim.order(
          s,
          FOE,
          s.troops.filter((t) => t.id >= from && t.o === FOE).map((t) => t.id),
          h.x,
          h.y,
        );
      }
      announce(s, 'The palace guard marches on your base', FOE, s.day === GUARD_FROM_DAY);
    }
    // And every dawn she has more people in, so that waiting costs something too
    if (s.day && hourOf(s) >= 4) {
      once(s, 'guests' + s.day, () => {
        addCrowd(s, FOE, (12 + s.day * 4) * push, ...PALACE);
        speakOnce(s, 'guests', 'duchess', 'I have invited some guests of my own.', 'glad');
      });
    }
    // She sends a party out early. Your friends set off at noon, for whatever of hers is nearest them.
    raid(
      s,
      () => {
        const [b] = s.structs.filter((b) => ally(s, b.o, ME)).sort((a, c) => at(a) - at(c) || a.id - c.id);
        return (
          b &&
          s.day > 0 && {
            n: Math.min(40, 8 + s.day * 4) * push,
            x: b.x,
            y: b.y,
            meet: [PALACE[0] - 290, PALACE[1] + 90],
            home: 34,
          }
        );
      },
      { at: 5, go: 8 },
    );
    for (const o of [FIRST_PAL + 1, FIRST_PAL + 2, FIRST_PAL + 4]) {
      raid(
        s,
        () => {
          const h = baseOf(s, o); // without one nobody marches, so the order below does not matter then
          const [b] = s.structs
            .filter((b) => b.o === FOE && (charge || at(b) > 260))
            .sort(
              (a, c) =>
                lengthOf(a.x - (h?.x as number), a.y - (h?.y as number)) -
                  lengthOf(c.x - (h?.x as number), c.y - (h?.y as number)) || a.id - c.id,
            );
          return (
            h &&
            b &&
            s.day > 0 && {
              n: 10 + Math.min(4, s.day) * 3,
              x: b.x,
              y: b.y,
              meet: [h.x + (PALACE[0] - h.x) * 0.3, h.y + (PALACE[1] - h.y) * 0.3],
              home: 6,
            }
          );
        },
        { o },
      );
    }
    flock(s, 1, { o: FIRST_PAL, from: 1 });
    if (s.day === DEADLINE - 1) {
      once(s, 'last', () => announce(s, 'Saturday. The builders come tomorrow', FOE, true));
    }
    if (s.day >= DEADLINE) {
      endMission(s, false, 'Sunday. The gap is bricked up, and everybody is sent home without cake.');
    }
  },
  goal: (s) => {
    const d = JOINT_GIVES_DAY - s.t / DAY;
    const e = DEADLINE - s.t / DAY;
    return {
      text: "Take the Duchess's palace",
      k: s.structs.find((b) => b.x === PALACE[0] && b.y === PALACE[1])?.cap || 0,
      foe: 1 - e / DEADLINE,
      foeText: d > 0 ? `The weak joint gives in ${daysLeft(d)}` : `The gap is mended in ${daysLeft(e)}`,
    };
  },
  marks: (s) => nameTags(s, [PALACE], 'Palace', 52),
  won: ['duchess', 'I only wanted everyone to visit. You were the only one who ever did, dear.'],
  prize: 'Nobody says anything. Then the Magpie turns out a pocket, and there are the stamps.',
};
