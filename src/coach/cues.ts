// The prompts that come up in the war itself, each when there is something to use it on.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import {
  wallLineAcross,
  buildingUnderAttack,
  supplyCrate,
  theirBaseFalling,
  nearestGrey,
  roomFor,
  hasPiece,
  countIdle,
  raiders,
  siegeCrate,
  hasSiegePower,
  canTakeTheirBase,
  nearestHill,
  hasPlaced,
  weakOutpost,
} from './chances.ts';
import { placeOf, FOE, areHeadingFor, baseOf, ME, myTroops, nameOf, selectAndTap } from './finding.ts';
import type { Cue, LineCue, PlaceCue } from './types.ts';

// In order of importance. What they are made of is in coach/types.ts: `Cue`, and `CueView` for `e`.
export const CUES: Cue[] = [
  {
    id: 'home',
    now: true,
    again: true,
    all: true,
    pace: 0.6,
    when: (s) => buildingUnderAttack(s),
    find: (s) => placeOf(buildingUnderAttack(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 56 }],
    done: (e) => !buildingUnderAttack(e.s),
    say: (e) => {
      const b = buildingUnderAttack(e.s);
      return `${e.foe} is taking your ${b ? nameOf(b) : 'building'}! ${selectAndTap(e)} it to throw them out.`;
    },
  },
  {
    id: 'win',
    now: true,
    again: true,
    most: 30,
    when: (s) => theirBaseFalling(s),
    done: (e) => !theirBaseFalling(e.s),
    say: (e) => `You are taking ${e.foe}'s base! Keep them there until the dial is full, and the war is won.`,
  },
  {
    id: 'raid',
    now: true,
    look: true,
    pace: 0.45,
    most: 16,
    tray: 'wall',
    when: (s) => s.players[ME].inv.wall > 2 && raiders(s).length > 2 && wallLineAcross(s),
    find: (s) => wallLineAcross(s)!,
    mark: (e) => [{ line: e.s.coach.at }],
    done: (e) => (hasPlaced('wall')(e) && !e.busy) || !raiders(e.s).length,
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
    when: hasPiece('strike'),
    done: hasPlaced('strike'),
    say: (e) => `You have an airstrike! Drag it onto a crowd of ${e.foe}'s troops, and keep your own away.`,
  },
  {
    id: 'siege',
    note: 'siege',
    again: true,
    all: true,
    most: 45,
    when: siegeCrate,
    find: (s) => placeOf(siegeCrate(s)!),
    mark: (e) => (areHeadingFor(e.s, e.s.coach.at, 80) ? [] : [{ at: e.s.coach.at, r: RULES.final.r }]),
    done: (e) => !siegeCrate(e.s),
    say: (e) =>
      areHeadingFor(e.s, e.s.coach.at, 80)
        ? `Hold the ring until it opens, and keep ${e.foe} out. For a day, walls will fall much faster to you.`
        : `A siege crate: ${RULES.final.troops} troops, and the power to break walls! ${selectAndTap(e)} its ring.`,
  },
  {
    id: 'crate',
    note: 'crate',
    all: true,
    most: 40,
    when: (s) => supplyCrate(s),
    find: (s) => placeOf(supplyCrate(s)!),
    mark: (e) => (areHeadingFor(e.s, e.s.coach.at, 80) ? [] : [{ at: e.s.coach.at, r: RULES.supply.r }]),
    done: (e) => !e.s.drops.some((d) => d.x === e.s.coach.at[0] && d.y === e.s.coach.at[1]),
    say: (e) =>
      areHeadingFor(e.s, e.s.coach.at, 80)
        ? 'Stay in the ring until it opens, and keep rivals out. It may hold troops, speed or an airstrike.'
        : `A supply crate is falling! ${selectAndTap(e)} its ring before ${e.foe} gets there.`,
  },
  {
    id: 'castle',
    again: true,
    tray: 'castle',
    most: 25,
    when: (s) => hasPiece('castle')(s) && roomFor(s, 'castle'),
    find: (s) => roomFor(s, 'castle')!,
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: hasPlaced('castle'),
    say: () => 'Your troops roll an extra die near a castle. Drag it to where you expect a fight.',
  },
  {
    id: 'more',
    again: true,
    tray: 'barracks',
    most: 25,
    when: (s) => hasPiece('barracks')(s) && roomFor(s, 'barracks'),
    find: (s) => roomFor(s, 'barracks')!,
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: hasPlaced('barracks'),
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
    when: (s) => myTroops(s).filter((t) => t.moving && Sim.charging(s, t)).length > 4,
    done: () => false,
    say: () =>
      'See the tails? Troops with a long run-up roll an extra die. So does anyone who hits from behind.',
  },
  {
    id: 'attack',
    again: true,
    all: true,
    most: 30,
    when: (s) => s.day > 0 && canTakeTheirBase(s) && !areHeadingFor(s, placeOf(baseOf(s, FOE)), 190, 5),
    find: (s) => placeOf(baseOf(s, FOE)),
    mark: (e) => [{ at: e.s.coach.at, r: 56 }],
    done: (e) => areHeadingFor(e.s, e.s.coach.at, 190, 5),
    say: (e) =>
      hasSiegePower(e.s, ME)
        ? `Siege power! Walls fall fast for a day. ${selectAndTap(e)} ${e.foe}'s base.`
        : `You can take ${e.foe}'s base now. Go for the win! ${selectAndTap(e)} it.`,
  },
  {
    id: 'grey',
    all: true,
    when: (s) => countIdle(s) > 9 && nearestGrey(s) && !areHeadingFor(s, placeOf(nearestGrey(s)!), 95),
    find: (s) => placeOf(nearestGrey(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 44 }],
    done: (e) =>
      areHeadingFor(e.s, e.s.coach.at, 95) ||
      !e.s.structs.some((b) => b.o < 0 && b.x === e.s.coach.at[0] && b.y === e.s.coach.at[1]),
    say: (e) => `Nobody owns this one yet. ${selectAndTap(e)} it before ${e.foe} does.`,
  },
  {
    id: 'rob',
    again: true,
    all: true,
    when: (s) => s.day > 0 && weakOutpost(s),
    find: (s) => placeOf(weakOutpost(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 44 }],
    done: (e) =>
      areHeadingFor(e.s, e.s.coach.at, 95, 5) ||
      !e.s.structs.some((b) => b.o === FOE && b.x === e.s.coach.at[0] && b.y === e.s.coach.at[1]),
    say: (e) =>
      `${e.foe}'s base is still too strong. ${selectAndTap(e)} this building, which has few guards.`,
  },
  {
    id: 'hill',
    note: 'hill',
    all: true,
    when: (s) =>
      s.day > 0 && countIdle(s) > 9 && nearestHill(s) && !areHeadingFor(s, placeOf(nearestHill(s)!), 90),
    find: (s) => placeOf(nearestHill(s)!),
    mark: (e) => [{ at: e.s.coach.at, r: 34 }],
    done: (e) => areHeadingFor(e.s, e.s.coach.at, 90, 5),
    say: (e) =>
      `Whoever stands higher rolls an extra die, and climbing is slow. ${selectAndTap(e)} the top before ${e.foe} does.`,
  },
] satisfies (PlaceCue | LineCue)[];
