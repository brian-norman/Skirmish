// Controls: not strategies, but what strategies must do better than.
import type { Strategy } from '../types.ts';

export const turtle: Strategy = {
  id: 'turtle',
  words: 'Sits at home behind walls. Must be a poor plan, but not a hopeless one',
  uses: ['wall', 'castle'],
  meant: [0.2, 0.9],
  mind: { firstRaid: 4, nerve: 3, guard: 18, loot: 0.3, want: { castle: 0.9, wall: 0.9 } },
};

export const aimless: Strategy = {
  id: 'aimless',
  words: 'Any card, and any troops to any building. If this does well, choices do not matter',
  uses: [],
  meant: [0, 0.5],
  mind: { stay: true, guard: 0, loot: 0, lurk: 0, aim: 0.2 },
  pick: (k) => (k.rnd() < 0.5 ? 0 : 1),
  plan(k) {
    if (k.rnd() >= 0.3) return;
    const struct = k.s.structs[Math.floor(k.rnd() * k.s.structs.length)];
    const some = k.hands(0).filter(() => k.rnd() < 0.5);
    k.send(some, struct, 999);
  },
};
