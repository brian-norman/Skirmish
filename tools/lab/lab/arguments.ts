// What was asked for on the command line of lab.ts.
import type { LevelName } from '../../../src/ai/types.ts';
import { SUITES, type SuiteName } from './suites.ts';

/** What to play and what to say about it. The first lines of lab.ts explain each. */
export interface Request {
  /** One report for each number of players. */
  players: number[];
  level: LevelName;
  /** How many wars, or duels of each pair. Without it, it depends on the number of players. */
  wars?: number;
  /** Other values for rules, as `crown.lead=1.1,…`. */
  set?: string;
  /** A file with rules of its own. */
  mod?: string;
  /** Another commit to compare with. */
  vs?: string;
  suite?: SuiteName;
  /** A file with real wars. */
  real?: string;
  /** Only these strategies. */
  only?: string[];
  /** Only this shape of map. */
  shape?: string;
  /** Also tell the length of wars by the kind of map. */
  withShapes: boolean;
}
/** The words that go with a command that makes no sense. */
export interface Complaint {
  complaint: string;
}

const LEVELS: readonly string[] = ['easy', 'normal', 'hard'] satisfies LevelName[];
const PLAYER_COUNTS = /^[2-8](,[2-8])*$/;
/** Those that are followed by something. */
const OPTION = /^--(wars|level|set|mod|vs|suite|real|only|shape)$/;
/** Fewer wars than this say nothing at all. In `strategies` it is per pair. */
const FEWEST_WARS = 6;
const FEWEST_DUELS = 2;

/** Is there such a level? */
const isLevel = (name: string): name is LevelName => LEVELS.includes(name);
/** Is there such a suite? */
const isSuite = (name: string): name is SuiteName => Object.hasOwn(SUITES, name);

/** Reads the arguments that came after `lab.ts`. */
export function readArguments(args: string[]): Request | Complaint {
  let players = [4];
  let withShapes = false;
  const given: Record<string, string | undefined> = {};
  for (let i = 0; i < args.length; i++) {
    const arg = args[i];
    if (PLAYER_COUNTS.test(arg)) players = arg.split(',').map(Number);
    else if (arg === '--shapes') withShapes = true;
    else if (OPTION.test(arg) && args[i + 1]) {
      given[arg.slice(2)] = args[i + 1];
      i++;
    } else return { complaint: `what is ${arg}? See the top of tools/lab/lab.ts` };
  }

  const { level = 'normal', suite, wars, set, mod, vs, real, only, shape } = given;
  const fewest = suite === 'strategies' ? FEWEST_DUELS : FEWEST_WARS;
  const makesSense =
    isLevel(level) && (suite === undefined || isSuite(suite)) && (!wars || Number(wars) >= fewest);
  if (!makesSense) return { complaint: 'see the top of tools/lab/lab.ts' };
  if (suite && SUITES[suite].players) players = [SUITES[suite].players];
  return {
    players,
    level,
    ...(wars && { wars: Number(wars) }),
    set,
    mod,
    vs,
    suite,
    real,
    only: only?.split(','),
    shape,
    withShapes,
  };
}
