// The high ground, again: hold the hilltop while the Mason builds the tower.
import * as Sim from '../../sim.ts';
import { ally } from '../../sim.ts';
import { end } from '../ending.ts';
import { hyp } from '../geometry.ts';
import { HILL, ridge } from '../maps/hilltop.ts';
import { base, crowd, posts } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { once } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { column, pounce } from '../scripts/marches.ts';
import { FOE, ME, PAL } from '../seats.ts';
import { say, tell } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

const SPIRE = 3;
const RAZE = 2.5;
const STORM = [16, 32, 40, 56, 64, 80, 88, 104, 112, 128, 136, 152, 160].map((h) => h / 24);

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
  look: (s, b) => b.o === PAL && b.x === HILL[0] && b.y === HILL[1] && 'tower',
  site: ({ mission: M }) => ({
    at: HILL,
    o: PAL,
    k: Math.max(0.12, 0.4 + (0.6 * M.held) / SPIRE - (0.4 * M.built) / RAZE),
  }),
  quote: 'The Mason is not speaking to you. I say we help them finish that tower.',
  how: `It takes ${SPIRE} days with nobody else up there. The Major charges the top at eight and at four.`,
  tip: 'Be on top, in numbers, before each charge. A castle up there helps.',
  build(color, seed, push) {
    const s = start(towerMission, 1600, 1100, color, seed, push);
    ridge(s);
    base(s, ME, 240, 640, 22);
    base(s, FOE, 1370, 440, 18 * push);
    base(s, PAL, 300, 220, 16);
    base(s, PAL + 1, 470, 960, 14);
    crowd(s, FOE, 12 * push, ...HILL);
    posts(s, -1, [
      [560, 480],
      [760, 900],
    ]);
    posts(
      s,
      FOE,
      [
        [1130, 230],
        [1160, 800],
      ],
      5 * push,
    );
    Object.assign(s.players[ME].inv, { castle: 1 });
    Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILL[0], y: HILL[1], r: 92 } });
    return s;
  },
  step(s, dt, push) {
    const M = s.mission;
    const z = M.zone;
    const at = (f: (friendly: boolean) => boolean) =>
      s.troops.some((t) => f(ally(s, t.o, ME)) && hyp(t.x - z.x, t.y - z.y) < z.r);
    const us = at((v) => v);
    const them = at((v) => !v);
    z.who = us && !them ? ME : them && !us ? FOE : -1;
    z.mixed = us && them;
    if (z.who === ME) M.held += dt / DAY;
    else if (z.who === FOE) M.built += dt / DAY;
    z.k = z.who === FOE ? M.built / RAZE : M.held / SPIRE;
    tell(s, 'hello', 'mason', 'You took this hill from me once.', 'cross');
    if (s.t > 5) tell(s, 'jam', 'magpie', 'We brought your trowel back.', 'glad');
    if (s.t > 10) tell(s, 'jam2', 'mason', 'There is jam on it.');
    if (M.held > 0.8) tell(s, 'saw', 'mason', 'From here I would have seen her army.');
    if (M.held > SPIRE / 2) tell(s, 'half', 'mason', 'You hold a hill well.', 'glad');
    if (s.day === 2) tell(s, 'hill', 'major', 'Who keeps putting hills here?', 'cross');
    if (M.built > RAZE * 0.6) once(s, 'warn', () => say(s, 'The Major is pulling it down', FOE, true));
    const ids = column(s, STORM, (i) => [(10 + i * 4) * push, 1480, 560]);
    if (ids) {
      Sim.order(s, FOE, ids, ...HILL);
      say(s, 'The Major charges the hill');
    }
    if (M.held > 0.1 && s.n % 90 === 0) {
      const mason = s.troops.filter((t) => t.o === PAL && !t.moving);
      const up = mason.filter((t) => hyp(t.tx - z.x, t.ty - z.y) < z.r).length;
      if (z.who === ME && up < 6) pounce(s, PAL, 6, z.x, z.y, 10);
    } // the builders come up once it is safe
    flock(s, 1, { o: PAL + 1, from: 1 });
    if (M.held >= SPIRE) {
      Sim.addStruct(s, 'castle', PAL, ...HILL);
      end(s, true);
    } else if (M.built >= RAZE) {
      end(s, false, 'The Major has pulled the tower down, and is standing under it.');
    }
  },
  goal: (s) => ({
    text: `Guard the builders: ${Math.min(SPIRE, s.mission.held).toFixed(1)} of ${SPIRE} days`,
    k: s.mission.held / SPIRE,
    foe: s.mission.built / RAZE,
    foeText: 'Pulled down by the Major',
  }),
  marks: (s) => (s.mission.held > 0 ? [] : [{ at: HILL, r: 92 }]),
  won: ['mason', 'Now we can see her coming. All of us.', 'glad'],
  prize: 'The Mason joins you. Your broken walls now mend at dawn.',
};
