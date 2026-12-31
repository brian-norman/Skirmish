// The twelve steps of the lesson.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import { startDuel, runDuel, duelPhase } from './duel.ts';
import { lengthOf, ME, places, RED } from './places.ts';
import {
  isHillHeld,
  giveSiegePower,
  dropSiegeCrate,
  campBarracks,
  removeRivalsAway,
  dropCrate,
  isAnyHeadingFor,
  countNear,
  gatherAtLeast,
  boxAround,
  SELECT_AND_TAP,
  rivalBase,
  countRivalsAway,
  addSquad,
} from './scene.ts';
import type { Step } from './types.ts';

// What they are made of is in tutorial/types.ts: `Step`, and `LessonView` for `e`.
export const STEPS: Step[] = [
  {
    id: 'charge',
    say: (e) =>
      isAnyHeadingFor(e.s, places.camp, 70)
        ? 'See the tails? That is a charge. Hitting someone from behind earns an extra die too.'
        : `Troops that run a good way before they hit roll an extra die. ${e.sel ? 'Tap' : SELECT_AND_TAP} this camp to charge it.`,
    all: true,
    enter: (s) => {
      gatherAtLeast(s, 12);
      addSquad(s, RED, 6, places.camp, -Math.PI / 2);
      s.structs.push({
        id: s.next++,
        k: 'barracks',
        o: RED,
        x: places.camp[0],
        y: places.camp[1] - 34,
        spawn: -1e6,
        capBy: -1,
        cap: 0,
      });
      s.crown = RED;
    },
    view: () => [...boxAround(places.post, 90), ...boxAround(places.camp, 70)],
    mark: (e) => (isAnyHeadingFor(e.s, places.camp, 70) ? [] : [{ at: places.camp, r: 40 }]),
    done: (e) => !countRivalsAway(e.s),
    skip: removeRivalsAway,
  },
  {
    id: 'crown',
    note: 'crown',
    say: (e) =>
      campBarracks(e.s).capBy === ME
        ? 'Stay close until the dial is full. Fresh troops will join you on the spot.'
        : isAnyHeadingFor(e.s, [campBarracks(e.s).x, campBarracks(e.s).y], 95)
          ? 'On their way. Robbing the strongest player pays.'
          : `The crown marks the strongest player, and robbing them pays. ${e.sel ? 'Tap' : SELECT_AND_TAP} this barracks to take it.`,
    all: true,
    view: () => [...boxAround(places.post, 80), ...boxAround(places.camp, 100)],
    mark: (e) =>
      campBarracks(e.s).capBy === ME || isAnyHeadingFor(e.s, [campBarracks(e.s).x, campBarracks(e.s).y], 95)
        ? []
        : [{ at: [campBarracks(e.s).x, campBarracks(e.s).y], r: 44 }],
    done: (e) => campBarracks(e.s).o === ME,
    skip: (s) => {
      const b = campBarracks(s);
      b.o = ME;
      b.capBy = -1;
      b.cap = 0;
    },
  },
  {
    id: 'crate',
    note: 'crate',
    say: (e) =>
      e.s.drops[0]?.capBy === ME
        ? 'Opening. Crates bring troops, an airstrike, a burst of speed, or rivals who switch sides.'
        : isAnyHeadingFor(e.s, places.crate, 60)
          ? 'Stay in the ring when it lands. In a real war, rivals will want it too.'
          : `A supply crate is falling! ${e.sel ? 'Tap' : SELECT_AND_TAP} the ring.`,
    all: true,
    enter: (s) => {
      s.crown = -1;
      gatherAtLeast(s, 10);
      s.players[ME].inv.strike = 0;
      dropCrate(s);
    },
    tick: (s) => {
      if (!s.drops.length && !s.players[ME].inv.strike) dropCrate(s);
    },
    view: () => [...boxAround(places.post, 80), ...boxAround(places.crate, 80)],
    mark: (e) =>
      e.s.drops[0]?.capBy === ME || isAnyHeadingFor(e.s, places.crate, 60)
        ? []
        : [{ at: places.crate, r: 66 }],
    done: (e) => e.s.players[ME].inv.strike > 0,
    skip: (s) => {
      s.drops = [];
      s.players[ME].inv.strike = 1;
    },
  },
  {
    id: 'strike',
    say: (e) =>
      e.s.bombs.length
        ? 'Incoming! Everyone sees where it will land, and has a moment to run.'
        : `You got an airstrike! Drag it onto ${e.foe}'s wall. It breaks walls and hits half of the troops there, even yours.`,
    tray: 'strike',
    view: () => [...boxAround(places.gate, 100), ...boxAround(places.foe, 140)],
    mark: (e) => (e.s.bombs.length ? [] : [{ at: places.gate, r: RULES.strike.r }]),
    done: (e) => e.s.players[ME].inv.strike < 1 && !e.s.bombs.length,
    skip: (s) => {
      s.players[ME].inv.strike = 0;
      s.bombs = [];
    },
  },
  {
    id: 'wood',
    note: 'wood',
    say: (e) =>
      e.s.lured
        ? 'Here they come, and they cannot see you! Whoever you hit from behind has the worst of it.'
        : isAnyHeadingFor(e.s, places.wood, 90)
          ? 'Forests hide troops until a rival is close.'
          : `Set an ambush. ${e.sel ? 'Tap' : SELECT_AND_TAP} the forest.`,
    all: true,
    enter: (s) => {
      gatherAtLeast(s, 12);
      s.lured = false;
    },
    tick: (s) => {
      if (!s.lured && countNear(s, places.wood, 80) >= 8) {
        s.lured = true;
        Sim.order(s, RED, addSquad(s, RED, 5, places.bait), ...places.lure);
      }
    },
    view: () => [...boxAround(places.wood, 110), places.bait, places.post],
    mark: (e) => (isAnyHeadingFor(e.s, places.wood, 90) ? [] : [{ at: places.wood, r: 60 }]),
    done: (e) => e.s.lured && !countRivalsAway(e.s),
    skip: removeRivalsAway,
  },
  {
    id: 'slope',
    note: 'hill',
    say: (e) =>
      ({
        wait: e.s.duel!.n
          ? `Now the other way round: ${e.foe} holds the top and you attack uphill.`
          : 'This is a hill, and each ring is a step up. You stand higher here, so you roll two dice.',
        shown: e.s.duel!.n
          ? 'Their best die counts now. Avoid attacking uphill: go round, or wait for them to come down.'
          : 'Your best die counts. From higher ground you win more than twice as often as they do.',
      })[duelPhase(e)],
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
    done: (e) => e.s.duel!.over,
  },
  {
    id: 'hill',
    say: (e) =>
      isAnyHeadingFor(e.s, places.hill, 80)
        ? 'Climbing is slow, so be there before your rival. Wait for them to come.'
        : `So take the high ground first. ${e.sel ? 'Tap' : SELECT_AND_TAP} the top of the hill.`,
    all: true,
    enter: (s) => gatherAtLeast(s, 12),
    view: () => [...boxAround(places.hill, 110), ...boxAround(places.me, 100)],
    mark: (e) => (isAnyHeadingFor(e.s, places.hill, 80) ? [] : [{ at: places.hill, r: 31, tag: 'The top' }]),
    done: (e) => isHillHeld(e.s),
    skip: (s) => {
      gatherAtLeast(s, 12);
      addSquad(s, ME, 8, places.hill);
    },
  },
  {
    id: 'uphill',
    pace: 0.45,
    halt: true,
    say: (e) =>
      e.s.troops.some((t) => t.o === RED && lengthOf(t.x - places.hill[0], t.y - places.hill[1]) < 100)
        ? `${e.foe} is fighting uphill: one die against your two. Watch who falls.`
        : `Here comes ${e.foe}! Climbing slows them down. Stay on top.`,
    enter: (s) => Sim.order(s, RED, addSquad(s, RED, 12, places.climb), ...places.hill),
    view: () => [...boxAround(places.hill, 100), ...boxAround(places.climb, 20)],
    done: (e) => !countRivalsAway(e.s),
    skip: removeRivalsAway,
  },
  {
    id: 'bridge',
    note: 'river',
    say: (e) =>
      isAnyHeadingFor(e.s, places.over, 70)
        ? 'They find the bridge by themselves when it is quicker.'
        : `Rivers are slow, and bad to fight in. Bridges are neither. ${e.sel ? 'Tap' : SELECT_AND_TAP} across the river.`,
    all: true,
    enter: (s) => gatherAtLeast(s, 16),
    view: () => [...boxAround(places.post, 80), ...boxAround(places.over, 70)],
    mark: (e) => (isAnyHeadingFor(e.s, places.over, 70) ? [] : [{ at: places.over, r: 50 }]),
    done: (e) => countNear(e.s, places.over, 90) >= 5,
  },
  {
    id: 'lake',
    note: 'lake',
    say: (e) =>
      isAnyHeadingFor(e.s, places.shore, 70)
        ? 'See them walk round? The ground between two shores is a good place to hold.'
        : `Lakes and the sea are too deep to cross. ${e.sel ? 'Tap' : SELECT_AND_TAP} the far side of the lake.`,
    all: true,
    enter: (s) => gatherAtLeast(s, 12, places.over),
    view: () => [...boxAround(places.over, 70), ...boxAround(places.shore, 60)],
    mark: (e) => (isAnyHeadingFor(e.s, places.shore, 70) ? [] : [{ at: places.shore, r: 44 }]),
    done: (e) => countNear(e.s, places.shore, 80) >= 5,
    skip: (s) => {
      addSquad(s, ME, 8, places.shore);
    },
  },
  {
    id: 'siege',
    note: ['final', 'siege'],
    say: (e) =>
      e.s.drops[0]?.capBy === ME
        ? 'Hold on! It brings troops and siege power: for a day, walls fall much faster.'
        : isAnyHeadingFor(e.s, places.over, 80)
          ? 'In the endgame, takeovers are twice as fast, and even walls round a base crumble.'
          : `Two sides left: the endgame! A siege crate lands between you. ${e.sel ? 'Tap' : SELECT_AND_TAP} the ring.`,
    all: true,
    enter: (s) => {
      s.final = s.t;
      gatherAtLeast(s, 12, places.shore);
      dropSiegeCrate(s);
    },
    tick: (s) => {
      if (!s.drops.length && !s.players[ME].siege) dropSiegeCrate(s);
    },
    view: () => [...boxAround(places.shore, 60), ...boxAround(places.over, 110)],
    mark: (e) =>
      e.s.drops[0]?.capBy === ME || isAnyHeadingFor(e.s, places.over, 80)
        ? []
        : [{ at: places.over, r: RULES.final.r }],
    done: (e) => e.s.players[ME].siege! > 0,
    skip: (s) => {
      s.drops = [];
      giveSiegePower(s);
    },
  },
  {
    id: 'take',
    say: (e) =>
      rivalBase(e.s).capBy === ME
        ? 'Stay until the dial is full. Whoever loses their last base is out.'
        : isAnyHeadingFor(e.s, places.foe, 150)
          ? `${e.foe} makes a last stand: cornered at their last base, their troops roll an extra die.`
          : `Now win the war! ${e.sel ? 'Tap' : SELECT_AND_TAP} ${e.foe}'s base.`,
    all: true,
    enter: (s) => {
      s.players[RED].stand = true;
      giveSiegePower(s);
    },
    view: () => [...boxAround(places.post, 60), ...boxAround(places.foe, 150)],
    mark: (e) =>
      rivalBase(e.s).capBy === ME || isAnyHeadingFor(e.s, places.foe, 150) ? [] : [{ at: places.foe, r: 56 }],
    done: () => false,
  }, // ends when the base falls
];
