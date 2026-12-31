// The prompts that come up in the war itself, each when there is something to use it on.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { PlayerId, Point, State } from '../sim/types.ts';
import {
  buildingUnderAttack,
  canTakeTheirBase,
  countIdle,
  hasPiece,
  hasPlaced,
  isTheirBaseFalling,
  nearestGrey,
  nearestHill,
  raiders,
  roomFor,
  siegeCrate,
  supplyCrate,
  wallLineAcross,
  weakOutpost,
} from './chances.ts';
import { areHeadingFor, baseOf, FOE, ME, myTroops, pointOf, selectAndTap } from './finding.ts';
import type { Place } from './finding.ts';
import type { Cue, LineCue, PlaceCue } from './types.ts';

/** Whoever is this near to a crate, or will be, goes for it. */
const AT_A_CRATE = 80;
/** The same for a building, their base and the top of a hill. */
const AT_A_BUILDING = 95;
const AT_THEIR_BASE = 190;
const AT_THE_TOP = 90;
/** So many are an attack, and not somebody on their way past. */
const IN_FORCE = 5;
/** With more than this standing still, there are some for a cue that is not urgent. */
const FEW_IDLE = 9;

/** Where something is, or null when there is nothing. */
const placeOf = (place: Place | null | undefined): Point | null => (place ? pointOf(place) : null);
/** The same, but null also when somebody is on their way there already. */
const placeToGoTo = (s: State, place: Place | null, radius: number): Point | null =>
  place && !areHeadingFor(s, pointOf(place), radius) ? pointOf(place) : null;

/** Whether a building of this owner still stands at a place. */
const isOwnedAt = (s: State, [x, y]: Point, isOwner: (owner: PlayerId) => boolean) =>
  s.structs.some((struct) => isOwner(struct.o) && struct.x === x && struct.y === y);

// In order of importance. What they are made of is in coach/types.ts: `Cue`, and `CueView` for `view`.
export const CUES: Cue[] = [
  {
    id: 'home',
    now: true,
    again: true,
    all: true,
    pace: 0.6,
    find: (s) => placeOf(buildingUnderAttack(s)),
    mark: ({ s }) => [{ at: s.coach.at, r: 56 }],
    done: ({ s }) => !buildingUnderAttack(s),
    say: (view) =>
      `${view.foe} is taking your ${buildingUnderAttack(view.s)?.k ?? 'building'}! ${selectAndTap(view)} it to throw them out.`,
  },
  {
    id: 'win',
    now: true,
    again: true,
    most: 30,
    when: isTheirBaseFalling,
    done: ({ s }) => !isTheirBaseFalling(s),
    say: ({ foe }) =>
      `You are taking ${foe}'s base! Keep them there until the dial is full, and the war is won.`,
  },
  {
    id: 'raid',
    now: true,
    look: true,
    pace: 0.45,
    most: 16,
    tray: 'wall',
    when: (s) => s.players[ME].inv.wall > 2 && raiders(s).length > 2,
    find: wallLineAcross,
    mark: ({ s }) => [{ line: s.coach.at }],
    done: (view) => (hasPlaced('wall')(view) && !view.busy) || !raiders(view.s).length,
    say: ({ foe, touch }) =>
      `${foe} is coming! ${touch ? 'Tap' : 'Click'} the wall button and draw a wall across their way. Your own troops walk through it.`,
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
    say: ({ foe }) =>
      `You have an airstrike! Drag it onto a crowd of ${foe}'s troops, and keep your own away.`,
  },
  {
    id: 'siege',
    note: 'siege',
    again: true,
    all: true,
    most: 45,
    find: (s) => placeOf(siegeCrate(s)),
    mark: ({ s }) => (areHeadingFor(s, s.coach.at, AT_A_CRATE) ? [] : [{ at: s.coach.at, r: RULES.final.r }]),
    done: ({ s }) => !siegeCrate(s),
    say: (view) =>
      areHeadingFor(view.s, view.s.coach.at, AT_A_CRATE)
        ? `Hold the ring until it opens, and keep ${view.foe} out. For a day, walls will fall much faster to you.`
        : `A siege crate: ${RULES.final.troops} troops, and the power to break walls! ${selectAndTap(view)} its ring.`,
  },
  {
    id: 'crate',
    note: 'crate',
    all: true,
    most: 40,
    find: (s) => placeOf(supplyCrate(s)),
    mark: ({ s }) =>
      areHeadingFor(s, s.coach.at, AT_A_CRATE) ? [] : [{ at: s.coach.at, r: RULES.supply.r }],
    done: ({ s }) => !s.drops.some((drop) => drop.x === s.coach.at[0] && drop.y === s.coach.at[1]),
    say: (view) =>
      areHeadingFor(view.s, view.s.coach.at, AT_A_CRATE)
        ? 'Stay in the ring until it opens, and keep rivals out. It may hold troops, speed or an airstrike.'
        : `A supply crate is falling! ${selectAndTap(view)} its ring before ${view.foe} gets there.`,
  },
  {
    id: 'castle',
    again: true,
    tray: 'castle',
    most: 25,
    when: hasPiece('castle'),
    find: (s) => roomFor(s, 'castle'),
    mark: ({ s }) => [{ at: s.coach.at, r: 34 }],
    done: hasPlaced('castle'),
    say: () => 'Your troops roll an extra die near a castle. Drag it to where you expect a fight.',
  },
  {
    id: 'more',
    again: true,
    tray: 'barracks',
    most: 25,
    when: hasPiece('barracks'),
    find: (s) => roomFor(s, 'barracks'),
    mark: ({ s }) => [{ at: s.coach.at, r: 34 }],
    done: hasPlaced('barracks'),
    say: () =>
      `Build your barracks! Each one trains troops and makes room for ${RULES.barracks.houses} more.`,
  },
  {
    id: 'gate',
    note: 'walls',
    still: true,
    most: 9,
    when: (s) => s.troops.some((troop) => troop.o === ME && !!troop.wall),
    done: () => false,
    say: ({ foe }) =>
      `${foe}'s walls stop you, so your troops break them. The more you send, the faster it goes.`,
  },
  {
    id: 'charge',
    still: true,
    most: 8,
    when: (s) => myTroops(s).filter((troop) => troop.moving && Sim.charging(s, troop)).length > 4,
    done: () => false,
    say: () =>
      'See the tails? Troops with a long run-up roll an extra die. So does anyone who hits from behind.',
  },
  {
    id: 'attack',
    again: true,
    all: true,
    most: 30,
    when: (s) =>
      s.day > 0 && canTakeTheirBase(s) && !areHeadingFor(s, pointOf(baseOf(s, FOE)), AT_THEIR_BASE, IN_FORCE),
    find: (s) => pointOf(baseOf(s, FOE)),
    mark: ({ s }) => [{ at: s.coach.at, r: 56 }],
    done: ({ s }) => areHeadingFor(s, s.coach.at, AT_THEIR_BASE, IN_FORCE),
    say: (view) =>
      Sim.sieging(view.s, ME)
        ? `Siege power! Walls fall fast for a day. ${selectAndTap(view)} ${view.foe}'s base.`
        : `You can take ${view.foe}'s base now. Go for the win! ${selectAndTap(view)} it.`,
  },
  {
    id: 'grey',
    all: true,
    when: (s) => countIdle(s) > FEW_IDLE,
    find: (s) => placeToGoTo(s, nearestGrey(s), AT_A_BUILDING),
    mark: ({ s }) => [{ at: s.coach.at, r: 44 }],
    done: ({ s }) =>
      areHeadingFor(s, s.coach.at, AT_A_BUILDING) || !isOwnedAt(s, s.coach.at, (owner) => owner < 0),
    say: (view) => `Nobody owns this one yet. ${selectAndTap(view)} it before ${view.foe} does.`,
  },
  {
    id: 'rob',
    again: true,
    all: true,
    when: (s) => s.day > 0,
    find: (s) => placeOf(weakOutpost(s)),
    mark: ({ s }) => [{ at: s.coach.at, r: 44 }],
    done: ({ s }) =>
      areHeadingFor(s, s.coach.at, AT_A_BUILDING, IN_FORCE) ||
      !isOwnedAt(s, s.coach.at, (owner) => owner === FOE),
    say: (view) =>
      `${view.foe}'s base is still too strong. ${selectAndTap(view)} this building, which has few guards.`,
  },
  {
    id: 'hill',
    note: 'hill',
    all: true,
    when: (s) => s.day > 0 && countIdle(s) > FEW_IDLE,
    find: (s) => placeToGoTo(s, nearestHill(s), AT_THE_TOP),
    mark: ({ s }) => [{ at: s.coach.at, r: 34 }],
    done: ({ s }) => areHeadingFor(s, s.coach.at, AT_THE_TOP, IN_FORCE),
    say: (view) =>
      `Whoever stands higher rolls an extra die, and climbing is slow. ${selectAndTap(view)} the top before ${view.foe} does.`,
  },
] satisfies (PlaceCue | LineCue)[];
