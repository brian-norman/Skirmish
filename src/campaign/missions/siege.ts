// Notice to quit: hold the house against the Major's charges, until the Magpie picks a side.
import * as Sim from '../../sim.ts';
import { ally } from '../../sim.ts';
import type { Point } from '../../sim/types.ts';
import { costumesAt } from '../costumes.ts';
import { endMission } from '../ending.ts';
import { baseOf } from '../holdings.ts';
import { addBase, addCrowd, addBarracks } from '../maps/settlements.ts';
import { blankMission } from '../maps/start.ts';
import { POSTS, PLAYER_HOUSE, MAGPIE_NEST, layValley } from '../maps/valley.ts';
import { once, notesOf } from '../notes.ts';
import { flock } from '../scripts/flock.ts';
import { column } from '../scripts/marches.ts';
import { FOE, ME, FIRST_PAL } from '../seats.ts';
import { announce, speak, speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';
import { daysLeft } from '../wording.ts';

/** Where the Magpie waits, across the river, before she picks a side. */
const BACK_YARD: Point = [965, 940];
/** Where she makes her stand: beside the player's house. */
const MAGPIE_STAND: Point = [955, 635];
/** How many come with her. */
const LOOTERS = 16;
/** It is won when this many days have passed: on Friday, as 0 is Monday. */
const DAYS_TO_HOLD_OUT = 4;
/** When the Major charges, in days since the start: at eight and at four. */
const CHARGE_TIMES = [16, 32, 40, 56, 64, 80, 88].map((h) => h / 24);

export const siegeMission: MissionDefinition<'siege'> = {
  id: 'siege',
  push: 1.35,
  from: 'major',
  foe: 'major',
  pals: ['magpie'],
  name: 'Notice to quit',
  task: 'Keep your base until Friday',
  look: costumesAt(['post', POSTS]),
  quote: 'You are evicted, by order of the Duchess! Whoever you are.',
  how: 'The Major charges at eight and at four. Far outnumbered, you make a last stand: an extra die near your base.',
  tip: 'Bring everyone home before eight and four. A castle beside the base helps them most.',
  build(color, seed, push) {
    const s = blankMission(siegeMission, 1700, 1200, color, seed, push);
    layValley(s);
    s.players[FIRST_PAL].team = FIRST_PAL; // the Magpie has yet to pick a side
    addBase(s, ME, ...PLAYER_HOUSE, 16);
    addBase(s, FOE, 1560, 170, 14 * push);
    addBase(s, FIRST_PAL, ...MAGPIE_NEST, 20);
    addBarracks(s, ME, POSTS, 4);
    addBarracks(s, FOE, [[1540, 560]], 6 * push);
    Object.assign(s.players[ME].inv, { castle: 1, wall: 12 });
    return s;
  },
  step(s, dt, push) {
    const h = baseOf(s, ME);
    const n = CHARGE_TIMES.length;
    speakOnce(s, 'hello', 'major', 'Chaaarge! Is this the right house?');
    if (s.t > 14) speakOnce(s, 'dear', 'duchess', 'I did so love having you, dear.', 'glad');
    const ids = column(s, CHARGE_TIMES, (i) => [(16 + i * 10) * push, 1640, 400]);
    if (ids && h) {
      Sim.order(s, FOE, ids, h.x, h.y);
      announce(
        s,
        s.mission.sent! < n ? 'The Major charges' : "The Major's last charge",
        FOE,
        s.mission.sent === n,
      );
    }
    if (s.t > 22) speakOnce(s, 'sign', 'post', 'An eviction. I am sorry. She stamped this one.');
    s.scripted = s.day < 1; // from now on whoever is far outnumbered at home makes a last stand
    // The Magpie seems to come for what is left, and waits across the river, out of reach. Then the Major charges, and she goes for him instead
    const P = notesOf(s, FIRST_PAL);
    const turn = CHARGE_TIMES[1] * DAY + 4;
    if (s.t > DAY * 0.8) {
      once(s, 'door', () => {
        const from = s.next;
        addCrowd(s, FIRST_PAL, LOOTERS, ...MAGPIE_NEST);
        P.band = s.troops.filter((t) => t.id >= from).map((t) => t.id);
        Sim.order(s, FIRST_PAL, P.band, ...BACK_YARD);
        speak(s, 'magpie', 'Evicted? Then I am having the doors.', 'glad');
        announce(s, 'The Magpie is coming to your back door', FIRST_PAL, true);
      });
    }
    if (s.t > turn) {
      once(s, 'join', () => {
        s.players[FIRST_PAL].team = ME;
        Object.assign(s.mission, { tune: 'magpie', chat: 1 });
        s.ev.push({ k: 'join', o: FIRST_PAL, x: 960, y: 720 });
        announce(s, 'The Magpie turns on the Major!', FIRST_PAL, true);
        speak(s, 'magpie', 'She did this to me. Same house!', 'cross');
        Sim.order(s, FIRST_PAL, P.band || [], ...MAGPIE_STAND);
      });
    }
    if (s.t > turn + 5) speakOnce(s, 'budge', 'magpie', 'Not this time. Budge up.', 'glad');
    if (s.day === 2) speakOnce(s, 'cold', 'duchess', 'Do give up, dear. Your soup is cold.', 'glad');
    if (s.t > DAY * 1.9) speakOnce(s, 'medal', 'major', 'You! Thief! Where is my medal?', 'cross');
    if (s.t > DAY * 1.9 + 6) speakOnce(s, 'which', 'magpie', 'Which one?', 'glad');
    if (s.day === 3) speakOnce(s, 'pension', 'major', 'I was promised a pension for this.');
    if (ally(s, FIRST_PAL, ME)) flock(s, 1, { o: FIRST_PAL, keep: 8 });
    if (s.day >= DAYS_TO_HOLD_OUT) endMission(s, true);
  },
  goal: (s) => {
    const d = DAYS_TO_HOLD_OUT - s.t / DAY;
    const i = s.mission.sent || 0;
    const b = baseOf(s, ME);
    const q = CHARGE_TIMES[i];
    return {
      text: `Keep your base: ${daysLeft(d)} to go`,
      k: 1 - d / DAYS_TO_HOLD_OUT,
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
