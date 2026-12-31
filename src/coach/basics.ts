// The five prompts that come first, and in order, while the rival sleeps.
import { RULES } from '../sim.ts';
import { placeOf, FOE, areHeadingFor, baseOf, ME, boxAround, firstBarracks } from './finding.ts';
import type { Basic } from './types.ts';

// What they are made of is in coach/types.ts: `Basic`, and `CoachView` for `e`.
export const BASICS: Basic[] = [
  {
    id: 'gather',
    say: (e) =>
      `These dots are your troops. Hold ${e.touch ? 'a finger' : 'the mouse button'} down on the star until the circle covers them all, then let go.`,
    hand: 'hold',
    view: (s) => [...boxAround(placeOf(baseOf(s, ME)), 130), ...boxAround(s.coach.post, 50)],
    mark: (e) => [{ at: placeOf(baseOf(e.s, ME)), r: 92, tag: 'Hold here' }],
    done: (e) => (e.sel > 0 && !e.busy) || areHeadingFor(e.s, e.s.coach.post, 95),
  },
  {
    id: 'send',
    say: (e) =>
      e.sel
        ? `Got them! Now ${e.touch ? 'tap' : 'click'} the grey barracks to take it.`
        : 'Pick up your troops again, or press Select all. Then tap the grey barracks.',
    all: true,
    mark: (e) => [{ at: e.s.coach.post, r: 44, tag: 'Barracks' }],
    done: (e) =>
      firstBarracks(e.s).o === ME || areHeadingFor(e.s, e.s.coach.post, RULES.barracks.attackRadius + 20),
  },
  {
    id: 'hold',
    say: (e) =>
      firstBarracks(e.s).capBy === ME
        ? 'You are taking it. Stay close until the dial is full.'
        : areHeadingFor(e.s, e.s.coach.post, 95)
          ? 'On their way! They walk there by themselves.'
          : 'Send your troops back to the grey barracks.',
    mark: (e) =>
      firstBarracks(e.s).capBy === ME || areHeadingFor(e.s, e.s.coach.post, 95)
        ? []
        : [{ at: e.s.coach.post, r: 44 }],
    done: (e) => firstBarracks(e.s).o === ME,
    well: (e) =>
      `It is yours! A barracks trains new troops for you. Take your time: ${e.foe} is asleep until you have tried everything.`,
  },
  {
    id: 'build',
    say: () => 'Now build a barracks of your own. Drag it from below into the ring.',
    tray: 'barracks',
    view: (s) => [...boxAround(placeOf(baseOf(s, ME)), 130), ...boxAround(s.coach.spot, 60)],
    mark: (e) => [{ at: e.s.coach.spot, r: 34, tag: 'Here' }],
    done: (e) => e.s.players[ME].inv.barracks < 1,
    well: () =>
      'Well built! New troops will come out of it from time to time. The more barracks you have, the faster your army grows.',
  },
  {
    id: 'look',
    say: (e) =>
      `Last one: look around. Drag the map to move it, and ${e.touch ? 'pinch' : 'scroll'} to zoom.`,
    hand: 'pan',
    mark: (e) => [{ at: placeOf(baseOf(e.s, FOE)), r: 56, tag: `${e.foe}'s base` }],
    done: (e) => (e.looked && !e.busy && e.wait > 6) || e.wait > 25,
    well: (e) =>
      `This is ${e.foe}'s base. Take it and you win! But build up an army first. You will be told when it is big enough.`,
    show: (s) => boxAround(placeOf(baseOf(s, FOE)), 170),
  },
];
