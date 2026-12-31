// The twelve steps of the lesson.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import { face, fight, phase } from './duel.ts';
import { hyp, ME, P, RED } from './places.ts';
import {
  atop,
  besiege,
  bring,
  camp,
  clear,
  crate,
  heading,
  mine,
  muster,
  near,
  pick,
  red,
  reds,
  squad,
} from './scene.ts';
import type { Step } from './types.ts';

// What they are made of is in tutorial/types.ts: `Step`, and `LessonView` for `e`.
const STEPS: Step[] = [
  {
    id: 'charge',
    say: (e) =>
      heading(e.s, P.camp, 70)
        ? 'See the tails? That is a charge. Hitting someone from behind earns an extra die too.'
        : `Troops that run a good way before they hit roll an extra die. ${e.sel ? 'Tap' : pick} this camp to charge it.`,
    all: true,
    enter: (s) => {
      muster(s, 12);
      squad(s, RED, 6, P.camp, -Math.PI / 2);
      s.structs.push({
        id: s.next++,
        k: 'barracks',
        o: RED,
        x: P.camp[0],
        y: P.camp[1] - 34,
        spawn: -1e6,
        capBy: -1,
        cap: 0,
      });
      s.crown = RED;
    },
    view: () => [...near(P.post, 90), ...near(P.camp, 70)],
    mark: (e) => (heading(e.s, P.camp, 70) ? [] : [{ at: P.camp, r: 40 }]),
    done: (e) => !reds(e.s),
    skip: clear,
  },
  {
    id: 'crown',
    note: 'crown',
    say: (e) =>
      camp(e.s).capBy === ME
        ? 'Stay close until the dial is full. Fresh troops will join you on the spot.'
        : heading(e.s, [camp(e.s).x, camp(e.s).y], 95)
          ? 'On their way. Robbing the strongest player pays.'
          : `The crown marks the strongest player, and robbing them pays. ${e.sel ? 'Tap' : pick} this barracks to take it.`,
    all: true,
    view: () => [...near(P.post, 80), ...near(P.camp, 100)],
    mark: (e) =>
      camp(e.s).capBy === ME || heading(e.s, [camp(e.s).x, camp(e.s).y], 95)
        ? []
        : [{ at: [camp(e.s).x, camp(e.s).y], r: 44 }],
    done: (e) => camp(e.s).o === ME,
    skip: (s) => {
      const b = camp(s);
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
        : heading(e.s, P.crate, 60)
          ? 'Stay in the ring when it lands. In a real war, rivals will want it too.'
          : `A supply crate is falling! ${e.sel ? 'Tap' : pick} the ring.`,
    all: true,
    enter: (s) => {
      s.crown = -1;
      muster(s, 10);
      s.players[ME].inv.strike = 0;
      crate(s);
    },
    tick: (s) => {
      if (!s.drops.length && !s.players[ME].inv.strike) crate(s);
    },
    view: () => [...near(P.post, 80), ...near(P.crate, 80)],
    mark: (e) => (e.s.drops[0]?.capBy === ME || heading(e.s, P.crate, 60) ? [] : [{ at: P.crate, r: 66 }]),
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
    view: () => [...near(P.gate, 100), ...near(P.foe, 140)],
    mark: (e) => (e.s.bombs.length ? [] : [{ at: P.gate, r: RULES.strike.r }]),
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
        : heading(e.s, P.wood, 90)
          ? 'Forests hide troops until a rival is close.'
          : `Set an ambush. ${e.sel ? 'Tap' : pick} the forest.`,
    all: true,
    enter: (s) => {
      muster(s, 12);
      s.lured = false;
    },
    tick: (s) => {
      if (!s.lured && mine(s, P.wood, 80) >= 8) {
        s.lured = true;
        Sim.order(s, RED, squad(s, RED, 5, P.bait), ...P.lure);
      }
    },
    view: () => [...near(P.wood, 110), P.bait, P.post],
    mark: (e) => (heading(e.s, P.wood, 90) ? [] : [{ at: P.wood, r: 60 }]),
    done: (e) => e.s.lured && !reds(e.s),
    skip: clear,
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
      })[phase(e)],
    enter: (s) =>
      face(
        s,
        P.hill,
        [
          [[2, 5], [4]],
          [[4], [1, 6]],
        ],
        [0, 1],
      ),
    view: () => near(P.hill, 110),
    still: true,
    tick: fight,
    done: (e) => e.s.duel!.over,
  },
  {
    id: 'hill',
    say: (e) =>
      heading(e.s, P.hill, 80)
        ? 'Climbing is slow, so be there before your rival. Wait for them to come.'
        : `So take the high ground first. ${e.sel ? 'Tap' : pick} the top of the hill.`,
    all: true,
    enter: (s) => muster(s, 12),
    view: () => [...near(P.hill, 110), ...near(P.me, 100)],
    mark: (e) => (heading(e.s, P.hill, 80) ? [] : [{ at: P.hill, r: 31, tag: 'The top' }]),
    done: (e) => atop(e.s),
    skip: (s) => {
      muster(s, 12);
      squad(s, ME, 8, P.hill);
    },
  },
  {
    id: 'uphill',
    pace: 0.45,
    halt: true,
    say: (e) =>
      e.s.troops.some((t) => t.o === RED && hyp(t.x - P.hill[0], t.y - P.hill[1]) < 100)
        ? `${e.foe} is fighting uphill: one die against your two. Watch who falls.`
        : `Here comes ${e.foe}! Climbing slows them down. Stay on top.`,
    enter: (s) => Sim.order(s, RED, squad(s, RED, 12, P.climb), ...P.hill),
    view: () => [...near(P.hill, 100), ...near(P.climb, 20)],
    done: (e) => !reds(e.s),
    skip: clear,
  },
  {
    id: 'bridge',
    note: 'river',
    say: (e) =>
      heading(e.s, P.over, 70)
        ? 'They find the bridge by themselves when it is quicker.'
        : `Rivers are slow, and bad to fight in. Bridges are neither. ${e.sel ? 'Tap' : pick} across the river.`,
    all: true,
    enter: (s) => muster(s, 16),
    view: () => [...near(P.post, 80), ...near(P.over, 70)],
    mark: (e) => (heading(e.s, P.over, 70) ? [] : [{ at: P.over, r: 50 }]),
    done: (e) => mine(e.s, P.over, 90) >= 5,
  },
  {
    id: 'lake',
    note: 'lake',
    say: (e) =>
      heading(e.s, P.shore, 70)
        ? 'See them walk round? The ground between two shores is a good place to hold.'
        : `Lakes and the sea are too deep to cross. ${e.sel ? 'Tap' : pick} the far side of the lake.`,
    all: true,
    enter: (s) => muster(s, 12, P.over),
    view: () => [...near(P.over, 70), ...near(P.shore, 60)],
    mark: (e) => (heading(e.s, P.shore, 70) ? [] : [{ at: P.shore, r: 44 }]),
    done: (e) => mine(e.s, P.shore, 80) >= 5,
    skip: (s) => {
      squad(s, ME, 8, P.shore);
    },
  },
  {
    id: 'siege',
    note: ['final', 'siege'],
    say: (e) =>
      e.s.drops[0]?.capBy === ME
        ? 'Hold on! It brings troops and siege power: for a day, walls fall much faster.'
        : heading(e.s, P.over, 80)
          ? 'In the endgame, takeovers are twice as fast, and even walls round a base crumble.'
          : `Two sides left: the endgame! A siege crate lands between you. ${e.sel ? 'Tap' : pick} the ring.`,
    all: true,
    enter: (s) => {
      s.final = s.t;
      muster(s, 12, P.shore);
      bring(s);
    },
    tick: (s) => {
      if (!s.drops.length && !s.players[ME].siege) bring(s);
    },
    view: () => [...near(P.shore, 60), ...near(P.over, 110)],
    mark: (e) =>
      e.s.drops[0]?.capBy === ME || heading(e.s, P.over, 80) ? [] : [{ at: P.over, r: RULES.final.r }],
    done: (e) => e.s.players[ME].siege! > 0,
    skip: (s) => {
      s.drops = [];
      besiege(s);
    },
  },
  {
    id: 'take',
    say: (e) =>
      red(e.s).capBy === ME
        ? 'Stay until the dial is full. Whoever loses their last base is out.'
        : heading(e.s, P.foe, 150)
          ? `${e.foe} makes a last stand: cornered at their last base, their troops roll an extra die.`
          : `Now win the war! ${e.sel ? 'Tap' : pick} ${e.foe}'s base.`,
    all: true,
    enter: (s) => {
      s.players[RED].stand = true;
      besiege(s);
    },
    view: () => [...near(P.post, 60), ...near(P.foe, 150)],
    mark: (e) => (red(e.s).capBy === ME || heading(e.s, P.foe, 150) ? [] : [{ at: P.foe, r: 56 }]),
    done: () => false,
  }, // ends when the base falls
];

export { STEPS };
