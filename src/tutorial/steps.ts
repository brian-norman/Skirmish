// The twelve steps of the lesson.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Point, State } from '../sim/types.ts';
import { duelOf, haveDiceLanded, runDuel, startDuel } from './duel.ts';
import { NEVER_TRAINS } from './map.ts';
import { CAMP_BARRACKS_ABOVE, campBarracks, ME, places, RED, rivalBase } from './places.ts';
import {
  addSquad,
  areRivalsAway,
  boxAround,
  countNear,
  dropCrate,
  gatherAtLeast,
  giveSiegePower,
  isAnyHeadingFor,
  isHillHeld,
  isOpeningCrate,
  removeRivalsAway,
  selectAndTap,
  sendRivals,
} from './scene.ts';
import type { Step } from './types.ts';

/** Which way a troop looks that faces up the map. */
const FACING_UP = -Math.PI / 2;

// Whether the learner's troops are where a step wants them, or on their way there
const isChargingCamp = (s: State) => isAnyHeadingFor(s, places.camp, 70);
const isGoingToRob = (s: State) => isAnyHeadingFor(s, campAt(s), 95);
const isGoingToCrate = (s: State) => isAnyHeadingFor(s, places.crate, 60);
const isGoingToWood = (s: State) => isAnyHeadingFor(s, places.wood, 90);
const isGoingUphill = (s: State) => isAnyHeadingFor(s, places.hill, 80);
const isCrossingRiver = (s: State) => isAnyHeadingFor(s, places.over, 70);
const isRoundingLake = (s: State) => isAnyHeadingFor(s, places.shore, 70);
const isGoingToSiegeCrate = (s: State) => isAnyHeadingFor(s, places.over, 80);
const isAttackingBase = (s: State) => isAnyHeadingFor(s, places.foe, 150);

const campAt = (s: State): Point => [campBarracks(s).x, campBarracks(s).y];

// What they are made of is in tutorial/types.ts: `Step`, and `LessonView` for `view`.
export const STEPS: Step[] = [
  {
    id: 'charge',
    say: (view) =>
      isChargingCamp(view.s)
        ? 'See the tails? That is a charge. Hitting someone from behind earns an extra die too.'
        : `Troops that run a good way before they hit roll an extra die. ${selectAndTap(view)} this camp to charge it.`,
    all: true,
    enter: (s) => {
      gatherAtLeast(s, 12);
      addSquad(s, RED, 6, places.camp, FACING_UP);
      s.structs.push({
        id: s.next++,
        k: 'barracks',
        o: RED,
        x: places.camp[0],
        y: places.camp[1] - CAMP_BARRACKS_ABOVE,
        spawn: NEVER_TRAINS,
        capBy: Sim.NOBODY,
        cap: 0,
      });
      s.crown = RED;
    },
    view: () => [...boxAround(places.post, 90), ...boxAround(places.camp, 70)],
    mark: ({ s }) => (isChargingCamp(s) ? [] : [{ at: places.camp, r: 40 }]),
    done: ({ s }) => !areRivalsAway(s),
    skip: removeRivalsAway,
  },
  {
    id: 'crown',
    note: 'crown',
    say: (view) => {
      if (campBarracks(view.s).capBy === ME) {
        return 'Stay close until the dial is full. Fresh troops will join you on the spot.';
      }
      if (isGoingToRob(view.s)) return 'On their way. Robbing the strongest player pays.';
      return `The crown marks the strongest player, and robbing them pays. ${selectAndTap(view)} this barracks to take it.`;
    },
    all: true,
    view: () => [...boxAround(places.post, 80), ...boxAround(places.camp, 100)],
    mark: ({ s }) => (campBarracks(s).capBy === ME || isGoingToRob(s) ? [] : [{ at: campAt(s), r: 44 }]),
    done: ({ s }) => campBarracks(s).o === ME,
    skip: (s) => {
      const barracks = campBarracks(s);
      barracks.o = ME;
      barracks.capBy = Sim.NOBODY;
      barracks.cap = 0;
    },
  },
  {
    id: 'crate',
    note: 'crate',
    say: (view) => {
      if (isOpeningCrate(view.s)) {
        return 'Opening. Crates bring troops, an airstrike, a burst of speed, or rivals who switch sides.';
      }
      if (isGoingToCrate(view.s)) {
        return 'Stay in the ring when it lands. In a real war, rivals will want it too.';
      }
      return `A supply crate is falling! ${selectAndTap(view)} the ring.`;
    },
    all: true,
    enter: (s) => {
      s.crown = Sim.NOBODY;
      gatherAtLeast(s, 10);
      s.players[ME].inv.strike = 0;
      dropCrate(s, 'strike', places.crate);
    },
    // Another one if this one has rotted away
    tick: (s) => {
      if (!s.drops.length && !s.players[ME].inv.strike) dropCrate(s, 'strike', places.crate);
    },
    view: () => [...boxAround(places.post, 80), ...boxAround(places.crate, 80)],
    mark: ({ s }) => (isOpeningCrate(s) || isGoingToCrate(s) ? [] : [{ at: places.crate, r: 66 }]),
    done: ({ s }) => s.players[ME].inv.strike > 0,
    skip: (s) => {
      s.drops = [];
      s.players[ME].inv.strike = 1;
    },
  },
  {
    id: 'strike',
    say: ({ s, foe }) =>
      s.bombs.length
        ? 'Incoming! Everyone sees where it will land, and has a moment to run.'
        : `You got an airstrike! Drag it onto ${foe}'s wall. It breaks walls and hits half of the troops there, even yours.`,
    tray: 'strike',
    view: () => [...boxAround(places.gate, 100), ...boxAround(places.foe, 140)],
    mark: ({ s }) => (s.bombs.length ? [] : [{ at: places.gate, r: RULES.strike.r }]),
    done: ({ s }) => s.players[ME].inv.strike < 1 && !s.bombs.length,
    skip: (s) => {
      s.players[ME].inv.strike = 0;
      s.bombs = [];
    },
  },
  {
    id: 'wood',
    note: 'wood',
    say: (view) => {
      if (view.s.lured) {
        return 'Here they come, and they cannot see you! Whoever you hit from behind has the worst of it.';
      }
      if (isGoingToWood(view.s)) return 'Forests hide troops until a rival is close.';
      return `Set an ambush. ${selectAndTap(view)} the forest.`;
    },
    all: true,
    enter: (s) => {
      gatherAtLeast(s, 12);
      s.lured = false;
    },
    // The rivals set out once enough lie in wait.
    tick: (s) => {
      if (s.lured || countNear(s, places.wood, 80) < 8) return;
      s.lured = true;
      sendRivals(s, 5, places.bait, places.lure);
    },
    view: () => [...boxAround(places.wood, 110), places.bait, places.post],
    mark: ({ s }) => (isGoingToWood(s) ? [] : [{ at: places.wood, r: 60 }]),
    done: ({ s }) => !!s.lured && !areRivalsAway(s),
    skip: removeRivalsAway,
  },
  {
    id: 'slope',
    note: 'hill',
    say: ({ s, foe }) => {
      const isUphill = duelOf(s).n > 0; // the second round
      if (haveDiceLanded(s)) {
        return isUphill
          ? 'Their best die counts now. Avoid attacking uphill: go round, or wait for them to come down.'
          : 'Your best die counts. From higher ground you win more than twice as often as they do.';
      }
      return isUphill
        ? `Now the other way round: ${foe} holds the top and you attack uphill.`
        : 'This is a hill, and each ring is a step up. You stand higher here, so you roll two dice.';
    },
    enter: (s) =>
      startDuel(
        s,
        places.hill,
        [
          [[2, 5], [4]],
          [[4], [1, 6]],
        ],
        [0, 1],
      ),
    view: () => boxAround(places.hill, 110),
    still: true,
    tick: runDuel,
    done: ({ s }) => duelOf(s).over,
  },
  {
    id: 'hill',
    say: (view) =>
      isGoingUphill(view.s)
        ? 'Climbing is slow, so be there before your rival. Wait for them to come.'
        : `So take the high ground first. ${selectAndTap(view)} the top of the hill.`,
    all: true,
    enter: (s) => gatherAtLeast(s, 12),
    view: () => [...boxAround(places.hill, 110), ...boxAround(places.me, 100)],
    mark: ({ s }) => (isGoingUphill(s) ? [] : [{ at: places.hill, r: 31, tag: 'The top' }]),
    done: ({ s }) => isHillHeld(s),
    skip: (s) => {
      gatherAtLeast(s, 12);
      addSquad(s, ME, 8, places.hill);
    },
  },
  {
    id: 'uphill',
    pace: 0.45,
    halt: true,
    say: ({ s, foe }) =>
      countNear(s, places.hill, 100, RED) > 0
        ? `${foe} is fighting uphill: one die against your two. Watch who falls.`
        : `Here comes ${foe}! Climbing slows them down. Stay on top.`,
    enter: (s) => sendRivals(s, 12, places.climb, places.hill),
    view: () => [...boxAround(places.hill, 100), ...boxAround(places.climb, 20)],
    done: ({ s }) => !areRivalsAway(s),
    skip: removeRivalsAway,
  },
  {
    id: 'bridge',
    note: 'river',
    say: (view) =>
      isCrossingRiver(view.s)
        ? 'They find the bridge by themselves when it is quicker.'
        : `Rivers are slow, and bad to fight in. Bridges are neither. ${selectAndTap(view)} across the river.`,
    all: true,
    enter: (s) => gatherAtLeast(s, 16),
    view: () => [...boxAround(places.post, 80), ...boxAround(places.over, 70)],
    mark: ({ s }) => (isCrossingRiver(s) ? [] : [{ at: places.over, r: 50 }]),
    done: ({ s }) => countNear(s, places.over, 90) >= 5,
  },
  {
    id: 'lake',
    note: 'lake',
    say: (view) =>
      isRoundingLake(view.s)
        ? 'See them walk round? The ground between two shores is a good place to hold.'
        : `Lakes and the sea are too deep to cross. ${selectAndTap(view)} the far side of the lake.`,
    all: true,
    enter: (s) => gatherAtLeast(s, 12, places.over),
    view: () => [...boxAround(places.over, 70), ...boxAround(places.shore, 60)],
    mark: ({ s }) => (isRoundingLake(s) ? [] : [{ at: places.shore, r: 44 }]),
    done: ({ s }) => countNear(s, places.shore, 80) >= 5,
    skip: (s) => {
      addSquad(s, ME, 8, places.shore);
    },
  },
  {
    id: 'siege',
    note: ['final', 'siege'],
    say: (view) => {
      if (isOpeningCrate(view.s)) {
        return 'Hold on! It brings troops and siege power: for a day, walls fall much faster.';
      }
      if (isGoingToSiegeCrate(view.s)) {
        return 'In the endgame, takeovers are twice as fast, and even walls round a base crumble.';
      }
      return `Two sides left: the endgame! A siege crate lands between you. ${selectAndTap(view)} the ring.`;
    },
    all: true,
    enter: (s) => {
      s.final = s.t;
      gatherAtLeast(s, 12, places.shore);
      dropCrate(s, 'siege', places.over);
    },
    // Another one if this one has rotted away
    tick: (s) => {
      if (!s.drops.length && !s.players[ME].siege) dropCrate(s, 'siege', places.over);
    },
    view: () => [...boxAround(places.shore, 60), ...boxAround(places.over, 110)],
    mark: ({ s }) =>
      isOpeningCrate(s) || isGoingToSiegeCrate(s) ? [] : [{ at: places.over, r: RULES.final.r }],
    done: ({ s }) => (s.players[ME].siege ?? 0) > 0,
    skip: (s) => {
      s.drops = [];
      giveSiegePower(s);
    },
  },
  {
    id: 'take',
    say: (view) => {
      if (rivalBase(view.s).capBy === ME) {
        return 'Stay until the dial is full. Whoever loses their last base is out.';
      }
      if (isAttackingBase(view.s)) {
        return `${view.foe} makes a last stand: cornered at their last base, their troops roll an extra die.`;
      }
      return `Now win the war! ${selectAndTap(view)} ${view.foe}'s base.`;
    },
    all: true,
    enter: (s) => {
      s.players[RED].stand = true;
      giveSiegePower(s);
    },
    view: () => [...boxAround(places.post, 60), ...boxAround(places.foe, 150)],
    mark: ({ s }) => (rivalBase(s).capBy === ME || isAttackingBase(s) ? [] : [{ at: places.foe, r: 56 }]),
    done: () => false, // it ends when the base falls
  },
];
