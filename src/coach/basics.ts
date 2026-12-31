// The five prompts that come first, and in order, while the rival sleeps.
import { RULES } from '../sim.ts';
import type { CoachedWar } from '../sim/types.ts';
import { areHeadingFor, baseOf, boxAround, firstBarracks, FOE, ME, pointOf } from './finding.ts';
import type { Basic } from './types.ts';

/** Whoever is this near to the first barracks, or will be, is there to take it. */
const AT_THE_BARRACKS = 95;

/** Whether the first barracks is being taken. */
const isTaking = (s: CoachedWar) => firstBarracks(s).capBy === ME;
/** Whether somebody is on their way to it, or there. */
const areOnTheirWay = (s: CoachedWar) => areHeadingFor(s, s.coach.post, AT_THE_BARRACKS);

// What they are made of is in coach/types.ts: `Basic`, and `CoachView` for `view`.
export const BASICS: Basic[] = [
  {
    id: 'gather',
    say: ({ touch }) =>
      `These dots are your troops. Hold ${touch ? 'a finger' : 'the mouse button'} down on the star until the circle covers them all, then let go.`,
    hand: 'hold',
    view: (s) => [...boxAround(pointOf(baseOf(s, ME)), 130), ...boxAround(s.coach.post, 50)],
    mark: ({ s }) => [{ at: pointOf(baseOf(s, ME)), r: 92, tag: 'Hold here' }],
    done: ({ s, sel, busy }) => (sel > 0 && !busy) || areOnTheirWay(s),
  },
  {
    id: 'send',
    say: ({ sel, touch }) =>
      sel
        ? `Got them! Now ${touch ? 'tap' : 'click'} the grey barracks to take it.`
        : 'Pick up your troops again, or press Select all. Then tap the grey barracks.',
    all: true,
    mark: ({ s }) => [{ at: s.coach.post, r: 44, tag: 'Barracks' }],
    done: ({ s }) =>
      firstBarracks(s).o === ME || areHeadingFor(s, s.coach.post, RULES.barracks.attackRadius + 20),
  },
  {
    id: 'hold',
    say: ({ s }) => {
      if (isTaking(s)) return 'You are taking it. Stay close until the dial is full.';
      if (areOnTheirWay(s)) return 'On their way! They walk there by themselves.';
      return 'Send your troops back to the grey barracks.';
    },
    mark: ({ s }) => (isTaking(s) || areOnTheirWay(s) ? [] : [{ at: s.coach.post, r: 44 }]),
    done: ({ s }) => firstBarracks(s).o === ME,
    well: ({ foe }) =>
      `It is yours! A barracks trains new troops for you. Take your time: ${foe} is asleep until you have tried everything.`,
  },
  {
    id: 'build',
    say: () => 'Now build a barracks of your own. Drag it from below into the ring.',
    tray: 'barracks',
    view: (s) => [...boxAround(pointOf(baseOf(s, ME)), 130), ...boxAround(s.coach.spot, 60)],
    mark: ({ s }) => [{ at: s.coach.spot, r: 34, tag: 'Here' }],
    done: ({ s }) => s.players[ME].inv.barracks < 1,
    well: () =>
      'Well built! New troops will come out of it from time to time. The more barracks you have, the faster your army grows.',
  },
  {
    id: 'look',
    say: ({ touch }) =>
      `Last one: look around. Drag the map to move it, and ${touch ? 'pinch' : 'scroll'} to zoom.`,
    hand: 'pan',
    mark: ({ s, foe }) => [{ at: pointOf(baseOf(s, FOE)), r: 56, tag: `${foe}'s base` }],
    done: ({ looked, busy, wait }) => (looked && !busy && wait > 6) || wait > 25,
    well: ({ foe }) =>
      `This is ${foe}'s base. Take it and you win! But build up an army first. You will be told when it is big enough.`,
    show: (s) => boxAround(pointOf(baseOf(s, FOE)), 170),
  },
];
