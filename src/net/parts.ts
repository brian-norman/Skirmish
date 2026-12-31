// What online play is played with. Everything in net/ goes through `parts`, so that a test can put something else in the place of one.
import * as AI from '../ai.ts';
import { Relay } from '../relay-client.ts';
import type { RelayApi } from '../relay-client.ts';
import * as Sim from '../sim.ts';

/** What online play uses of the modules in `parts`. Whatever a test puts in their place needs no more than this. */
interface Parts {
  AI: {
    step: typeof AI.step;
    /** Only its keys are looked at. */
    LEVELS: object;
  };
  Relay: { find(): Promise<RelayApi | null> };
  Sim: Pick<typeof Sim, 'apply' | 'choose' | 'fit' | 'mark' | 'step'>;
}

/** What is played with, unless a test puts something else in its place. */
export const parts: Parts = { AI, Relay, Sim };
