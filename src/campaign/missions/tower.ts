// The high ground, again: hold the hilltop while the Mason builds the tower.
import * as Sim from '../../sim.ts';
import { ally } from '../../sim.ts';
import type { MissionWar, Point } from '../../sim/types.ts';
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
import type { HoldZone } from '../state.ts';
import { DAY } from '../time.ts';
import type { MissionDefinition } from '../types.ts';

/** The friends, by their seats. */
const MASON = FIRST_PAL;
const MAGPIE = FIRST_PAL + 1;

/** It is won once the hilltop has been held for this many days. */
const DAYS_TO_BUILD = 3;
/** It is lost once the Major has held it for this many. */
const DAYS_TO_PULL_DOWN = 2.5;
/** When the Major charges the top, in days since the start: at eight and at four. */
const CHARGE_TIMES = [16, 32, 40, 56, 64, 80, 88, 104, 112, 128, 136, 152, 160].map((hour) => hour / 24);
/** Where a charge forms up: east of the hill. */
const CHARGE_FROM: Point = [1480, 560];
/** How far from the middle of the top somebody still stands on it. */
const TOP_RADIUS = 92;

/** The Mason's builders wait until the player has held the top for this many days. */
const DAYS_BEFORE_BUILDERS = 0.1;
/** So many set out at a time, as long as there are fewer than that on the top. */
const BUILDERS = 6;
/** So many stay at the Mason's base. */
const BUILDERS_AT_HOME = 10;
/** Steps between two looks at whether more builders are needed. */
const STEPS_BETWEEN_BUILDERS = 90;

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
  look: (s, wearer) => wearer.o === MASON && wearer.x === HILLTOP[0] && wearer.y === HILLTOP[1] && 'tower',
  // It is begun already. Holding the top finishes it, and losing the top wears it down, though never to nothing.
  site: ({ mission: notes }) => ({
    at: HILLTOP,
    o: MASON,
    k: Math.max(0.12, 0.4 + (0.6 * notes.held) / DAYS_TO_BUILD - (0.4 * notes.built) / DAYS_TO_PULL_DOWN),
  }),
  quote: 'The Mason is not speaking to you. I say we help them finish that tower.',
  how: `It takes ${DAYS_TO_BUILD} days with nobody else up there. The Major charges the top at eight and at four.`,
  tip: 'Be on top, in numbers, before each charge. A castle up there helps.',
  build(color, seed, push) {
    const s = blankMission(towerMission, 1600, 1100, color, seed, push);
    layHilltop(s);
    addBase(s, ME, 240, 640, 22);
    addBase(s, FOE, 1370, 440, 18 * push);
    addBase(s, MASON, 300, 220, 16);
    addBase(s, MAGPIE, 470, 960, 14);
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
    Object.assign(s.mission, { held: 0, built: 0, zone: { x: HILLTOP[0], y: HILLTOP[1], r: TOP_RADIUS } });
    return s;
  },
  step(s, dt, push) {
    watchTheTop(s, dt);
    tellStory(s);
    chargeTheTop(s, push);
    sendBuilders(s);
    flock(s, 1, { o: MAGPIE, from: 1 });
    decide(s);
  },
  goal: (s) => ({
    text: `Guard the builders: ${Math.min(DAYS_TO_BUILD, s.mission.held).toFixed(1)} of ${DAYS_TO_BUILD} days`,
    k: s.mission.held / DAYS_TO_BUILD,
    foe: s.mission.built / DAYS_TO_PULL_DOWN,
    foeText: 'Pulled down by the Major',
  }),
  marks: (s) => (s.mission.held > 0 ? [] : [{ at: HILLTOP, r: TOP_RADIUS }]),
  won: ['mason', 'Now we can see her coming. All of us.', 'glad'],
  prize: 'The Mason joins you. Your broken walls now mend at dawn.',
};

/** Works out who has the top to themselves, and adds this step to the time they have held it. */
function watchTheTop(s: MissionWar<'tower'>, dt: number) {
  const notes = s.mission;
  const { zone } = notes;
  const us = isOnTop(s, zone, true);
  const them = isOnTop(s, zone, false);
  zone.who = soleHolder(us, them);
  zone.mixed = us && them;
  if (zone.who === ME) notes.held += dt / DAY;
  else if (zone.who === FOE) notes.built += dt / DAY;
  zone.k = zone.who === FOE ? notes.built / DAYS_TO_PULL_DOWN : notes.held / DAYS_TO_BUILD;
}

/** Does anybody of the player's side, or of the other one, stand on the top? */
const isOnTop = (s: MissionWar, zone: HoldZone, isOurs: boolean) =>
  s.troops.some(
    (troop) => ally(s, troop.o, ME) === isOurs && lengthOf(troop.x - zone.x, troop.y - zone.y) < zone.r,
  );

/** Who has the top, if only one side is there. */
function soleHolder(us: boolean, them: boolean) {
  if (us === them) return Sim.NOBODY;
  return us ? ME : FOE;
}

/** What is said on the way. Times are in seconds. */
function tellStory(s: MissionWar<'tower'>) {
  const { held, built } = s.mission;
  speakOnce(s, 'hello', 'mason', 'You took this hill from me once.', 'cross');
  if (s.t > 5) speakOnce(s, 'jam', 'magpie', 'We brought your trowel back.', 'glad');
  if (s.t > 10) speakOnce(s, 'jam2', 'mason', 'There is jam on it.');
  if (held > 0.8) speakOnce(s, 'saw', 'mason', 'From here I would have seen her army.');
  if (held > DAYS_TO_BUILD / 2) speakOnce(s, 'half', 'mason', 'You hold a hill well.', 'glad');
  if (s.day === 2) speakOnce(s, 'hill', 'major', 'Who keeps putting hills here?', 'cross');
  if (built > DAYS_TO_PULL_DOWN * 0.6) {
    once(s, 'warn', () => announce(s, 'The Major is pulling it down', FOE, true));
  }
}

/** The Major's columns go straight for the top at their hours, each bigger than the last. */
function chargeTheTop(s: MissionWar<'tower'>, push: number) {
  const ids = column(s, CHARGE_TIMES, (i) => [(10 + i * 4) * push, ...CHARGE_FROM]);
  if (!ids) return;
  Sim.order(s, FOE, ids, ...HILLTOP);
  announce(s, 'The Major charges the hill');
}

/** The builders come up once it is safe. */
function sendBuilders(s: MissionWar<'tower'>) {
  const { held, zone } = s.mission;
  if (held <= DAYS_BEFORE_BUILDERS || s.n % STEPS_BETWEEN_BUILDERS !== 0 || zone.who !== ME) return;
  const builders = s.troops.filter(
    (troop) => troop.o === MASON && !troop.moving && lengthOf(troop.tx - zone.x, troop.ty - zone.y) < zone.r,
  );
  if (builders.length < BUILDERS) pounce(s, MASON, BUILDERS, zone.x, zone.y, BUILDERS_AT_HOME);
}

/** Ends the mission once the tower is finished, or pulled down. */
function decide(s: MissionWar<'tower'>) {
  if (s.mission.held >= DAYS_TO_BUILD) {
    Sim.addStruct(s, 'castle', MASON, ...HILLTOP);
    endMission(s, true);
  } else if (s.mission.built >= DAYS_TO_PULL_DOWN) {
    endMission(s, false, 'The Major has pulled the tower down, and is standing under it.');
  }
}
