// Ways of playing that are pitted against each other, laid over the ordinary computer.
import type { Mind } from '../../../src/ai/types.ts';
import type { Aim } from '../metrics.ts';
import type { GameModules } from '../versions.ts';

export type SuiteName = 'skill' | 'styles' | 'strategies' | 'cards';

interface Suite {
  /** It is only for tables of this size. */
  players?: number;
  /** The way each seat plays in a war, or null for the ordinary one. The wars have numbers, and every way comes to every seat in turn. */
  seats: (players: number, war: number) => (string | null)[];
}

const STYLES = ['rusher', 'turtle', 'builder', 'scavenger'];
const CARDS = ['barracks', 'castle', 'wall', 'strike'];

/** Everyone in a list has a seat. */
const inTurn = (ways: string[]) => (players: number, war: number) =>
  Array.from({ length: players }, (_, seat) => ways[(seat + war) % ways.length]);

export const SUITES: Record<SuiteName, Suite> = {
  skill: {
    seats: (players, war) =>
      Array.from({ length: players }, (_, seat) => (seat === war % players ? 'hard' : null)),
  },
  styles: { players: STYLES.length, seats: inTurn(STYLES) },
  cards: { players: CARDS.length, seats: inTurn(CARDS) },
  // tables.ts says who sits where.
  strategies: { seats: () => [] },
};

/** How each of these ways differs from the ordinary computer. */
export const mindsOf = (AI: GameModules['ai']): Record<string, Mind> => ({
  hard: AI.LEVELS.hard,
  // Attacks at once, with nearly everyone.
  rusher: { firstRaid: 0, nerve: 1.1, guard: 2, share: 0.95, loot: 0.3 },
  // Sits behind walls.
  turtle: { firstRaid: 4, nerve: 3, guard: 18, loot: 0.3, want: { castle: 0.9, wall: 0.9 } },
  // Grows first, fights later.
  builder: { firstRaid: 2, nerve: 1.8, guard: 7, loot: 0.3, want: { barracks: 2 } },
  // Lives off crates.
  scavenger: { nerve: 1.8, guard: 4, loot: 1, want: { strike: 1 } },
  // Each always takes its card when it is dealt.
  ...Object.fromEntries(CARDS.map((card) => [card, { want: { [card]: 9 } }])),
});

/**
 * What each way should win, as a multiple of an even share. Better play should win more, not always. Sitting still must be the worst style,
 * but not a hopeless one, and every card a real choice.
 */
export function fairShares(suite: SuiteName, players: number): Record<string, Aim> {
  const fair: Aim = [0.6, 1.5];
  if (suite === 'styles') return { rusher: fair, turtle: [0.2, 0.9], builder: fair, scavenger: fair };
  if (suite === 'cards') return Object.fromEntries(CARDS.map((card) => [card, fair]));
  if (players < 3) return { hard: [1.2, 1.6] };
  return { hard: players < 4 ? [1.25, 2.1] : [1.3, 2.5] };
}
