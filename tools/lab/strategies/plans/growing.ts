// Plans that take their time: they grow first and fight later.
import type { Strategy } from '../types.ts';

export const allrounder: Strategy = {
  id: 'allrounder',
  words: 'A bit of everything: the ordinary computer',
  uses: [],
  mind: {},
};

export const expander: Strategy = {
  id: 'expander',
  words: 'Grabs every grey building, then lives off the land',
  uses: ['neutrals', 'barracks'],
  shows: 'greys',
  mind: { guard: 3, firstRaid: 1.5, nerve: 1.5, want: { barracks: 1 } },
  plan(k) {
    const hands = k.hands(2);
    for (const grey of k.greys().sort((a, b) => k.far(a) - k.far(b))) {
      if (!k.going(grey)) k.send(hands, grey, k.need(grey, 1.2), true);
    }
  },
};

export const boomer: Strategy = {
  id: 'boomer',
  words: 'Barracks first, fighting later, then one big army',
  uses: ['barracks'],
  shows: 'first',
  mind: { firstRaid: 2, nerve: 1.5, guard: 5, share: 0.9, want: { barracks: 3 } },
};

export const finisher: Strategy = {
  id: 'finisher',
  words: 'Stays strong and out of trouble, and wins the endgame with the siege crate',
  uses: ['final', 'castle'],
  shows: 'sieges',
  mind: { firstRaid: 2, nerve: 1.6, guard: 7, want: { barracks: 1, castle: 0.5 } },
  plan(k) {
    if (k.s.final === null) return;
    const hands = k.hands(3);
    const crate = k.s.drops.find((drop) => drop.k === 'siege');
    if (crate) {
      k.send(hands, crate, 999);
      return;
    }
    const goal = k.weakest();
    if (k.sieging() && goal && hands.length >= 8) k.send(hands, goal, 999);
  },
};
