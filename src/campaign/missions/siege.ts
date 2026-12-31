// Notice to quit: hold the house against the Major's charges, until the Magpie picks a side.
import * as Sim from '../../sim.ts';
import { ally } from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { looks } from '../costumes.ts';
import { end } from '../ending.ts';
import { home } from '../holdings.ts';
import { base, crowd, posts } from '../maps/settlements.ts';
import { start } from '../maps/start.ts';
import { DOORS, HOUSE, NEST, valley } from '../maps/valley.ts';
import { once, own } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { column } from '../scripts/marches.ts';
import { FOE, ME, PAL } from '../seats.ts';
import { say, speak, tell } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { left } from '../wording.ts';

const YARD: Point = [965, 940];
const STAND: Point = [955, 635];
const LOOT = 16;
const FRIDAY = 4;
const CHARGES = [16, 32, 40, 56, 64, 80, 88].map((h) => h / 24);

export const siegeMission: MissionDefinition<'siege'> = {
  id: 'siege',
  push: 1.35,
  from: 'major',
  foe: 'major',
  pals: ['magpie'],
  name: 'Notice to quit',
  task: 'Keep your base until Friday',
  look: looks(['post', DOORS]),
  quote: 'You are evicted, by order of the Duchess! Whoever you are.',
  how: 'The Major charges at eight and at four. Far outnumbered, you make a last stand: an extra die near your base.',
  tip: 'Bring everyone home before eight and four. A castle beside the base helps them most.',
  build(color, seed, push) {
    const s = start(siegeMission, 1700, 1200, color, seed, push);
    valley(s);
    s.players[PAL].team = PAL; // the Magpie has yet to pick a side
    base(s, ME, ...HOUSE, 16);
    base(s, FOE, 1560, 170, 14 * push);
    base(s, PAL, ...NEST, 20);
    posts(s, ME, DOORS, 4);
    posts(s, FOE, [[1540, 560]], 6 * push);
    Object.assign(s.players[ME].inv, { castle: 1, wall: 12 });
    return s;
  },
  step(s, dt, push) {
    const h = home(s, ME);
    const n = CHARGES.length;
    tell(s, 'hello', 'major', 'Chaaarge! Is this the right house?');
    if (s.t > 14) tell(s, 'dear', 'duchess', 'I did so love having you, dear.', 'glad');
    const ids = column(s, CHARGES, (i) => [(16 + i * 10) * push, 1640, 400]);
    if (ids && h) {
      Sim.order(s, FOE, ids, h.x, h.y);
      say(
        s,
        s.mission.sent! < n ? 'The Major charges' : "The Major's last charge",
        FOE,
        s.mission.sent === n,
      );
    }
    if (s.t > 22) tell(s, 'sign', 'post', 'An eviction. I am sorry. She stamped this one.');
    s.scripted = s.day < 1; // from now on whoever is far outnumbered at home makes a last stand
    // The Magpie seems to come for what is left, and waits across the river, out of reach. Then the Major charges, and she goes for him instead
    const P = own(s, PAL);
    const turn = CHARGES[1] * DAY + 4;
    if (s.t > DAY * 0.8) {
      once(s, 'door', () => {
        const from = s.next;
        crowd(s, PAL, LOOT, ...NEST);
        P.band = s.troops.filter((t) => t.id >= from).map((t) => t.id);
        Sim.order(s, PAL, P.band, ...YARD);
        speak(s, 'magpie', 'Evicted? Then I am having the doors.', 'glad');
        say(s, 'The Magpie is coming to your back door', PAL, true);
      });
    }
    if (s.t > turn) {
      once(s, 'join', () => {
        s.players[PAL].team = ME;
        Object.assign(s.mission, { tune: 'magpie', chat: 1 });
        s.ev.push({ k: 'join', o: PAL, x: 960, y: 720 });
        say(s, 'The Magpie turns on the Major!', PAL, true);
        speak(s, 'magpie', 'She did this to me. Same house!', 'cross');
        Sim.order(s, PAL, P.band || [], ...STAND);
      });
    }
    if (s.t > turn + 5) tell(s, 'budge', 'magpie', 'Not this time. Budge up.', 'glad');
    if (s.day === 2) tell(s, 'cold', 'duchess', 'Do give up, dear. Your soup is cold.', 'glad');
    if (s.t > DAY * 1.9) tell(s, 'medal', 'major', 'You! Thief! Where is my medal?', 'cross');
    if (s.t > DAY * 1.9 + 6) tell(s, 'which', 'magpie', 'Which one?', 'glad');
    if (s.day === 3) tell(s, 'pension', 'major', 'I was promised a pension for this.');
    if (ally(s, PAL, ME)) flock(s, 1, { o: PAL, keep: 8 });
    if (s.day >= FRIDAY) end(s, true);
  },
  goal: (s) => {
    const d = FRIDAY - s.t / DAY;
    const i = s.mission.sent || 0;
    const b = home(s, ME);
    const q = CHARGES[i];
    return {
      text: `Keep your base: ${left(d)} to go`,
      k: 1 - d / FRIDAY,
      foe: b?.cap || (q ? 1 - Math.min(1, (q - s.t / DAY) * 2) : 0),
      foeText: b?.cap
        ? 'They are in your base!'
        : q
          ? `Next charge at ${q % 1 < 0.5 ? 'eight' : 'four'}`
          : 'No more charges',
    };
  },
  marks: () => [],
  won: ['magpie', 'The chair, the guard, the door. Nobody stayed for me. Shall we rob her pantry?', 'glad'],
  prize: 'The Magpie joins you. Crates now open twice as fast for you.',
};
