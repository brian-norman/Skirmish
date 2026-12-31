// How each character plays.
import type { Mind, MindName } from './types.ts';

// Campaign characters, foes and friends, have a mind of their own: these are laid over the level. One object that everyone shares, and that the
// instruments and the tests add minds to.
const MINDS: Record<MindName, Mind> & Record<string, Mind | undefined> = {
  mason: { guard: 10, stay: true, posts: 2, loot: 0, lurk: 0, want: { wall: 1.4, castle: 0.8 } },
  magpie: {
    guard: 6,
    stay: true,
    shy: true,
    posts: 3,
    loot: 0,
    lurk: 0,
    want: { strike: 0.6, castle: -1, wall: -0.6 },
  },
  bees: {
    guard: 8,
    stay: true,
    shy: true,
    posts: 2,
    loot: 0,
    lurk: 0,
    want: { barracks: 0.8, strike: -1.5, castle: -0.6 },
  },
  major: { guard: 8, stay: true, posts: 2, loot: 0, lurk: 0, want: { strike: 1, wall: -1 } },
  duchess: { guard: 14, stay: true, posts: 2, loot: 0, lurk: 0, want: { castle: 0.6 } },
  post: { guard: 8, stay: true, posts: 3, loot: 0, lurk: 0, want: { barracks: 0.6, strike: -0.6 } },
  // The rival in the first war (coach.ts), who only comes when sent
  novice: { guard: 14, stay: true, posts: 2, loot: 0.3, lurk: 0, want: { castle: -0.6 } },
};

export { MINDS };
