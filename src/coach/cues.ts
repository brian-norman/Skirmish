// The prompts that come up in the war itself, each when there is something to use it on.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import {
  across,
  attacked,
  crate,
  falling,
  grey,
  ground,
  has,
  idle,
  raiders,
  siege,
  sieging,
  strong,
  summit,
  used,
  weak,
} from './chances.ts';
import { at, FOE, heading, home, ME, mine, name, pick } from './finding.ts';
import type { Cue, LineCue, PlaceCue } from './types.ts';

// In order of importance. What they are made of is in coach/types.ts: `Cue`, and `CueView` for `e`.
const CUES: Cue[] = [
  {
    id: 'home',
    now: true,
    again: true,
    all: true,
    pace: 0.6,
    when: (s) => attacked(s),
    find: (s) => at(attacked(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 56 }],
    done: (e) => !attacked(e.s),
    say: (e) => {
      const b = attacked(e.s);
      return `${e.foe} is taking your ${b ? name(b) : 'building'}! ${pick(e)} it to throw them out.`;
    },
  },
  {
    id: 'win',
    now: true,
    again: true,
    most: 30,
    when: (s) => falling(s),
    done: (e) => !falling(e.s),
    say: (e) => `You are taking ${e.foe}'s base! Keep them there until the dial is full, and the war is won.`,
  },
  {
    id: 'raid',
    now: true,
    look: true,
    pace: 0.45,
    most: 16,
    tray: 'wall',
    when: (s) => s.players[ME].inv.wall > 2 && raiders(s).length > 2 && across(s),
    find: (s) => across(s)!,
    mark: (e) => [{ line: e.s.coach.at }],
    done: (e) => (used('wall')(e) && !e.busy) || !raiders(e.s).length,
    say: (e) =>
      `${e.foe} is coming! ${e.touch ? 'Tap' : 'Click'} the wall button and draw a wall across their way. Your own troops walk through it.`,
  },
  {
    id: 'dice',
    note: 'dice',
    still: true,
    most: 5,
    when: (s) => s.players[ME].kills + s.players[ME].lost > 0,
    done: () => false,
    say: () =>
      'Troops fight by themselves. Each rolls a die and the higher number lives, so bring more than they have.',
  },
  {
    id: 'strike',
    again: true,
    tray: 'strike',
    most: 25,
    when: has('strike'),
    done: used('strike'),
    say: (e) => `You have an airstrike! Drag it onto a crowd of ${e.foe}'s troops, and keep your own away.`,
  },
  {
    id: 'siege',
    note: 'siege',
    again: true,
    all: true,
    most: 45,
    when: siege,
    find: (s) => at(siege(s)!),
    mark: (e) => (heading(e.s, e.s.coach.at, 80) ? [] : [{ at: e.s.coach.at, r: RULES.final.r }]),
    done: (e) => !siege(e.s),
    say: (e) =>
      heading(e.s, e.s.coach.at, 80)
        ? `Hold the ring until it opens, and keep ${e.foe} out. For a day, walls will fall much faster to you.`
        : `A siege crate: ${RULES.final.troops} troops, and the power to break walls! ${pick(e)} its ring.`,
  },
  {
    id: 'crate',
    note: 'crate',
    all: true,
    most: 40,
    when: (s) => crate(s),
    find: (s) => at(crate(s)!),
    mark: (e) => (heading(e.s, e.s.coach.at, 80) ? [] : [{ at: e.s.coach.at, r: RULES.supply.r }]),
    done: (e) => !e.s.drops.some((d) => d.x === e.s.coach.at[0] && d.y === e.s.coach.at[1]),
    say: (e) =>
      heading(e.s, e.s.coach.at, 80)
        ? 'Stay in the ring until it opens, and keep rivals out. It may hold troops, speed or an airstrike.'
        : `A supply crate is falling! ${pick(e)} its ring before ${e.foe} gets there.`,
  },
  {
    id: 'castle',
    again: true,
    tray: 'castle',
    most: 25,
    when: (s) => has('castle')(s) && ground(s, 'castle'),
    find: (s) => ground(s, 'castle')!,
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: used('castle'),
    say: () => 'Your troops roll an extra die near a castle. Drag it to where you expect a fight.',
  },
  {
    id: 'more',
    again: true,
    tray: 'barracks',
    most: 25,
    when: (s) => has('barracks')(s) && ground(s, 'barracks'),
    find: (s) => ground(s, 'barracks')!,
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: used('barracks'),
    say: () =>
      `Build your barracks! Each one trains troops and makes room for ${RULES.barracks.houses} more.`,
  },
  {
    id: 'gate',
    note: 'walls',
    still: true,
    most: 9,
    when: (s) => s.troops.some((t) => t.o === ME && t.wall),
    done: () => false,
    say: (e) =>
      `${e.foe}'s walls stop you, so your troops break them. The more you send, the faster it goes.`,
  },
  {
    id: 'charge',
    still: true,
    most: 8,
    when: (s) => mine(s).filter((t) => t.moving && Sim.charging(s, t)).length > 4,
    done: () => false,
    say: () =>
      'See the tails? Troops with a long run-up roll an extra die. So does anyone who hits from behind.',
  },
  {
    id: 'attack',
    again: true,
    all: true,
    most: 30,
    when: (s) => s.day > 0 && strong(s) && !heading(s, at(home(s, FOE)), 190, 5),
    find: (s) => at(home(s, FOE)),
    mark: (e) => [{ at: e.s.coach.at, r: 56 }],
    done: (e) => heading(e.s, e.s.coach.at, 190, 5),
    say: (e) =>
      sieging(e.s, ME)
        ? `Siege power! Walls fall fast for a day. ${pick(e)} ${e.foe}'s base.`
        : `You can take ${e.foe}'s base now. Go for the win! ${pick(e)} it.`,
  },
  {
    id: 'grey',
    all: true,
    when: (s) => idle(s) > 9 && grey(s) && !heading(s, at(grey(s)!), 95),
    find: (s) => at(grey(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 44 }],
    done: (e) =>
      heading(e.s, e.s.coach.at, 95) ||
      !e.s.structs.some((b) => b.o < 0 && b.x === e.s.coach.at[0] && b.y === e.s.coach.at[1]),
    say: (e) => `Nobody owns this one yet. ${pick(e)} it before ${e.foe} does.`,
  },
  {
    id: 'rob',
    again: true,
    all: true,
    when: (s) => s.day > 0 && weak(s),
    find: (s) => at(weak(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 44 }],
    done: (e) =>
      heading(e.s, e.s.coach.at, 95, 5) ||
      !e.s.structs.some((b) => b.o === FOE && b.x === e.s.coach.at[0] && b.y === e.s.coach.at[1]),
    say: (e) => `${e.foe}'s base is still too strong. ${pick(e)} this building, which has few guards.`,
  },
  {
    id: 'hill',
    note: 'hill',
    all: true,
    when: (s) => s.day > 0 && idle(s) > 9 && summit(s) && !heading(s, at(summit(s)!), 90),
    find: (s) => at(summit(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: (e) => heading(e.s, e.s.coach.at, 90, 5),
    say: (e) =>
      `Whoever stands higher rolls an extra die, and climbing is slow. ${pick(e)} the top before ${e.foe} does.`,
  },
] satisfies (PlaceCue | LineCue)[];

export { CUES };
