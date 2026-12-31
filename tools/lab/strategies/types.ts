// What a strategy is made of. Types only: nothing here runs.
import type { Mind } from '../../../src/ai/types.ts';
import type { Rules } from '../../../src/sim.ts';
import type { Piece } from '../../../src/sim/types.ts';
import type { Aim } from '../metrics/measures.ts';
import type { Trait } from '../metrics/records.ts';
import type { Kit } from './kit.ts';

/** Something to remember from one time the plan is asked to the next. Empty at first. */
export type Memory = Record<string, unknown>;

/** A plan people are likely to follow, as a script that a computer can play. */
export interface Strategy {
  id: string;
  /** What a person would say they are doing. */
  words: string;
  /** The entries of RULES this plan leans on. It is left out of any game that lacks one of them or has it switched off. */
  uses: (keyof Rules)[];
  /** It is only for that many players or more. */
  from?: number;
  /** How to tell that the script really does it: a trait that must be clearly above ('strikes') or below ('-first') the average. */
  shows?: Trait | `-${Trait}`;
  /** Laid over the ordinary computer (LEVELS in ai.ts). `stay`: it only defends and opens crates, the plan does the attacking. */
  mind: Mind;
  /** Pieces only the plan may place, so the computer does not put them somewhere random first. */
  keeps?: Piece[];
  /** Which morning card. Without it: the computer's taste, shifted by `mind.want`. */
  pick?(k: Kit): 0 | 1;
  /**
   * Runs about as often as the computer thinks, and gives orders before it does. Orders go through the same functions as a person's. Use
   * `k.rnd()`, never Math.random. The wars played with a plan are kept until its own text changes, so whatever it needs belongs inside it or in `Kit`.
   */
  plan?(k: Kit, memory: Memory): void;
  /** It is a control, not a strategy: how much of an even share it should win. It is not counted. */
  meant?: Aim;
}
