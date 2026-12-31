// The high ground, again: hold the hilltop while the Mason builds the tower.
import * as Sim from '../../sim.ts';
import { ally } from '../../sim.ts';
import { endMission } from '../ending.ts';
import { lengthOf } from '../geometry.ts';
import { HILLTOP, layHilltop } from '../maps/hilltop.ts';
import { addBase, addCrowd, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { column, pounce } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

/** It is won once the hilltop has been held for this many days. */
const DAYS_TO_BUILD = 3;
/** It is lost once the Major has held it for this many. */
const DAYS_TO_PULL_DOWN = 2.5;
/** When the Major charges the top, in days since the start: at eight and at four. */
const CHARGE_TIMES = [16, 32, 40, 56, 64, 80, 88, 104, 112, 128, 136, 152, 160].map((h) => h / 24);

export const towerMission: MissionDefinition<'tower'> = {
  id: 'tower',
  push: 1.9,
  star: 'mason',
  from: 'magpie',
  foe: 'major',
  pals: ['mason', 'magpie'],
  name: 'The high ground, again',
  task: 'Hold the hilltop while the Mason builds',
  piece: 'tower',
  look: (s, b) => b.o === FIRST_PAL && b.x === HILLTOP[0] && b.y === HILLTOP[1] && 'tower',
  site: ({ mission: M }) => ({
    at: HILLTOP,
    o: FIRST_PAL,
    k: Math.max(0.12, 0.4 + (0.6 * M.held) / DAYS_TO_BUILD - (0.4 * M.built) / DAYS_TO_PULL_DOWN),
  }),
  quote: 'The Mason is not speaking to you. I say we help them finish that tower.',
  how: `It takes ${DAYS_TO_BUILD} days with nobody else up there. The Major charges the top at eight and at four.`,
  tip: 'Be on top, in numbers, before each charge. A castle up there helps.',
  build(color, seed, push) {
    const s = blankMission(towerMission, 1600, 1100, color, seed, push);
    layHilltop(s);
    addBase(s, ME, 240, 640, 22);
    addBase(s, FOE, 1370, 440, 18 * push);
    addBase(s, FIRST_PAL, 300, 220, 16);
    addBase(s, FIRST_PAL + 1, 470, 960, 14);
    addCrowd(s, FOE, 12 * push, ...HILLTOP);
    addBarracks(s, -1, [
      [560, 480],
      [760, 900],
    ]);
    addBarracks(
      s,
      FOE,
      [
        [1130, 230],
        [1160, 800],
      ],
      5 * push,
    );
    Object.assign(s.players[ME].inv, { castle: 1 });
    Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILLTOP[0], y: HILLTOP[1], r: 92 } });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const z = M.zone;
    const at = (f: (friendly: boolean) => boolean) =>
      s.troops.some((t) => f(ally(s, t.o, ME)) && lengthOf(t.x - z.x, t.y - z.y) < z.r);
    const us = at((v) => v);
    const them = at((v) => !v);
    z.who = us && !them ? ME : them && !us ? FOE : -1;
    z.mixed = us && them;
    if (z.who === ME) M.held += dt / DAY;
    else if (z.who === FOE) M.built += dt / DAY;
    z.k = z.who === FOE ? M.built / DAYS_TO_PULL_DOWN : M.held / DAYS_TO_BUILD;
    speakOnce(s, 'hello', 'mason', 'You took this hill from me once.', 'cross');
    if (s.t > 5) speakOnce(s, 'jam', 'magpie', 'We brought your trowel back.', 'glad');
    if (s.t > 10) speakOnce(s, 'jam2', 'mason', 'There is jam on it.');
    if (M.held > 0.8) speakOnce(s, 'saw', 'mason', 'From here I would have seen her army.');
    if (M.held > DAYS_TO_BUILD / 2) speakOnce(s, 'half', 'mason', 'You hold a hill well.', 'glad');
    if (s.day === 2) speakOnce(s, 'hill', 'major', 'Who keeps putting hills here?', 'cross');
    if (M.built > DAYS_TO_PULL_DOWN * 0.6) {
      once(s, 'warn', () => announce(s, 'The Major is pulling it down', FOE, true));
    }
    const ids = column(s, CHARGE_TIMES, (i) => [(10 + i * 4) * push, 1480, 560]);
    if (ids) {
      Sim.order(s, FOE, ids, ...HILLTOP);
      announce(s, 'The Major charges the hill');
    }
    if (M.held > 0.1 && s.n % 90 === 0) {
      const mason = s.troops.filter((t) => t.o === FIRST_PAL && !t.moving);
      const up = mason.filter((t) => lengthOf(t.tx - z.x, t.ty - z.y) < z.r).length;
      if (z.who === ME && up < 6) pounce(s, FIRST_PAL, 6, z.x, z.y, 10);
    } // the builders come up once it is safe
    flock(s, 1, { o: FIRST_PAL + 1, from: 1 });
    if (M.held >= DAYS_TO_BUILD) {
      Sim.addStruct(s, 'castle', FIRST_PAL, ...HILLTOP);
      endMission(s, true);
    } else if (M.built >= DAYS_TO_PULL_DOWN) {
      endMission(s, false, 'The Major has pulled the tower down, and is standing under it.');
    }
  },
  goal: (s) => ({
    text: `Guard the builders: ${Math.min(DAYS_TO_BUILD, s.mission.held).toFixed(1)} of ${DAYS_TO_BUILD} days`,
    k: s.mission.held / DAYS_TO_BUILD,
    foe: s.mission.built / DAYS_TO_PULL_DOWN,
    foeText: 'Pulled down by the Major',
  }),
  marks: (s) => (s.mission.held > 0 ? [] : [{ at: HILLTOP, r: 92 }]),
  won: ['mason', 'Now we can see her coming. All of us.', 'glad'],
  prize: 'The Mason joins you. Your broken walls now mend at dawn.',
};
