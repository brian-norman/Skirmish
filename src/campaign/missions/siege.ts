// Notice to quit: hold the house against the Major's charges, until the Magpie picks a side.
import * as Sim from '../../sim.ts';
import { ally } from '../../sim.ts';
import type { MissionWar, Point } from '../../sim/types.ts';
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

/** The Magpie, who is on nobody's side until she joins the player. */
const MAGPIE = FIRST_PAL;
/** Where the Magpie waits, across the river, before she picks a side. */
const BACK_YARD: Point = [965, 940];
/** Where she makes her stand: beside the player's house. */
const MAGPIE_STAND: Point = [955, 635];
/** Where the camera turns as she joins the player: between the two. */
const JOINING_VIEW: Point = [960, 720];
/** How many come with her. */
const LOOTERS = 16;

/** It is won when this many days have passed: on Friday, as 0 is Monday. */
const DAYS_TO_HOLD_OUT = 4;
/** When the Major charges, in days since the start: at eight and at four. */
const CHARGE_TIMES = [16, 32, 40, 56, 64, 80, 88].map((hour) => hour / 24);
/** When the Magpie sets out for the player's house, in seconds. */
const LOOTERS_COME_AT = DAY * 0.8;
/** When she picks her side, in seconds: just after the second charge. */
const MAGPIE_TURNS_AT = CHARGE_TIMES[1] * DAY + 4;
/** When the Major misses his medal, in seconds. */
const MEDAL_MISSED_AT = DAY * 1.9;

const MAJOR_BASE: Point = [1560, 170];
const MAJOR_BARRACKS: Point = [1540, 560];
/** Where his columns form up. */
const COLUMN_FORMS_UP: Point = [1640, 400];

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
    s.players[MAGPIE].team = MAGPIE; // she has yet to pick a side
    addBase(s, ME, ...PLAYER_HOUSE, 16);
    addBase(s, FOE, ...MAJOR_BASE, 14 * push);
    addBase(s, MAGPIE, ...MAGPIE_NEST, 20);
    addBarracks(s, ME, POSTS, 4);
    addBarracks(s, FOE, [MAJOR_BARRACKS], 6 * push);
    Object.assign(s.players[ME].inv, { castle: 1, wall: 12 });
    return s;
  },
  step(s, dt, push) {
    speakOnce(s, 'hello', 'major', 'Chaaarge! Is this the right house?');
    if (s.t > 14) speakOnce(s, 'dear', 'duchess', 'I did so love having you, dear.', 'glad');
    charge(s, push);
    if (s.t > 22) speakOnce(s, 'sign', 'post', 'An eviction. I am sorry. She stamped this one.');
    s.scripted = s.day < 1; // from now on whoever is far outnumbered at home makes a last stand
    bringTheMagpie(s);
    tellTheStory(s);
    if (ally(s, MAGPIE, ME)) flock(s, 1, { o: MAGPIE, keep: 8 });
    if (s.day >= DAYS_TO_HOLD_OUT) endMission(s, true);
  },
  goal(s) {
    const daysToGo = DAYS_TO_HOLD_OUT - s.t / DAY;
    return {
      text: `Keep your base: ${daysLeft(daysToGo)} to go`,
      k: 1 - daysToGo / DAYS_TO_HOLD_OUT,
      ...danger(s),
    };
  },
  marks: () => [],
  won: ['magpie', 'The chair, the guard, the door. Nobody stayed for me. Shall we rob her pantry?', 'glad'],
  prize: 'The Magpie joins you. Crates now open twice as fast for you.',
};

/** Sends the Major's next column at the player's base when its hour has come. Each is bigger than the last. */
function charge(s: MissionWar<'siege'>, push: number) {
  const home = baseOf(s, ME);
  const ids = column(s, CHARGE_TIMES, (i) => [(16 + i * 10) * push, ...COLUMN_FORMS_UP]);
  if (!ids || !home) return;
  Sim.order(s, FOE, ids, home.x, home.y);
  const isLast = s.mission.sent === CHARGE_TIMES.length;
  announce(s, isLast ? "The Major's last charge" : 'The Major charges', FOE, isLast);
}

/**
 * The Magpie seems to come for what is left, and waits across the river, out of reach. Then the Major charges, and she goes for him instead.
 */
function bringTheMagpie(s: MissionWar<'siege'>) {
  const notes = notesOf(s, MAGPIE);
  if (s.t > LOOTERS_COME_AT) {
    once(s, 'door', () => {
      const firstId = s.next;
      addCrowd(s, MAGPIE, LOOTERS, ...MAGPIE_NEST);
      notes.band = s.troops.filter((troop) => troop.id >= firstId).map((troop) => troop.id);
      Sim.order(s, MAGPIE, notes.band, ...BACK_YARD);
      speak(s, 'magpie', 'Evicted? Then I am having the doors.', 'glad');
      announce(s, 'The Magpie is coming to your back door', MAGPIE, true);
    });
  }
  if (s.t > MAGPIE_TURNS_AT) {
    once(s, 'join', () => {
      s.players[MAGPIE].team = ME;
      Object.assign(s.mission, { tune: 'magpie', chat: 1 });
      s.ev.push({ k: 'join', o: MAGPIE, x: JOINING_VIEW[0], y: JOINING_VIEW[1] });
      announce(s, 'The Magpie turns on the Major!', MAGPIE, true);
      speak(s, 'magpie', 'She did this to me. Same house!', 'cross');
      Sim.order(s, MAGPIE, notes.band || [], ...MAGPIE_STAND);
    });
  }
  if (s.t > MAGPIE_TURNS_AT + 5) speakOnce(s, 'budge', 'magpie', 'Not this time. Budge up.', 'glad');
}

/** What is said while the house holds out. */
function tellTheStory(s: MissionWar<'siege'>) {
  if (s.day === 2) speakOnce(s, 'cold', 'duchess', 'Do give up, dear. Your soup is cold.', 'glad');
  if (s.t > MEDAL_MISSED_AT) speakOnce(s, 'medal', 'major', 'You! Thief! Where is my medal?', 'cross');
  if (s.t > MEDAL_MISSED_AT + 6) speakOnce(s, 'which', 'magpie', 'Which one?', 'glad');
  if (s.day === 3) speakOnce(s, 'pension', 'major', 'I was promised a pension for this.');
}

/**
 * How near the house is to being lost, for the panel at the top: how far it is taken, or how soon the next charge comes, over the last half day
 * before it.
 */
function danger(s: MissionWar<'siege'>): { foe: number; foeText: string } {
  const home = baseOf(s, ME);
  if (home?.cap) return { foe: home.cap, foeText: 'They are in your base!' };
  const nextCharge = CHARGE_TIMES[s.mission.sent || 0];
  if (!nextCharge) return { foe: 0, foeText: 'No more charges' };
  return {
    foe: 1 - Math.min(1, (nextCharge - s.t / DAY) * 2),
    foeText: `Next charge at ${nextCharge % 1 < 0.5 ? 'eight' : 'four'}`,
  };
}
