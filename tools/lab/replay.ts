// Plays one war from start to end and reduces everything that happens in it to a hash, so two versions of the game can be
// compared exactly. Shared by same.ts (against another commit), and the tests golden and engines (against the hashes in golden.json).
// The last of these runs it inside a browser, so nothing here may need Node.
import type * as AIModule from '../../src/ai.ts';
import type * as CampaignModule from '../../src/campaign.ts';
import type * as SimModule from '../../src/sim.ts';
import type { State } from '../../src/sim/types.ts';

const STEPS_PER_SECOND = 30;
const STEP_SECONDS = 1 / STEPS_PER_SECOND;
const FINGERPRINT_EVERY = STEPS_PER_SECOND;
const WHOLE_STATE_EVERY = 10 * STEPS_PER_SECOND;
const CHECKPOINT_EVERY = 30 * STEPS_PER_SECOND;
export const CHECKPOINT_SECONDS = CHECKPOINT_EVERY / STEPS_PER_SECOND;
const PLAYER_ORDERS_EVERY = 3 * STEPS_PER_SECOND;
const MISSION_LIMIT = 5000;
const WAR_LIMIT = 30000;

/** The modules of the game, of any version. */
export interface Game {
  Sim: typeof SimModule;
  AI: typeof AIModule;
  Campaign: typeof CampaignModule;
}

interface AnyWar {
  seed: number;
  level: string;
}
export interface OrdinaryWar extends AnyWar {
  players: number;
  teams?: number[] | null;
  mission?: undefined;
}
/** `form` and `done` are explained in campaign.ts. */
export interface MissionWar extends AnyWar {
  mission: string;
  form?: number;
  done?: Record<string, number>;
}
export type War = OrdinaryWar | MissionWar;

/** What is needed of a hash, so that a browser can bring something of its own. crypto.createHash('sha256') has it. */
export interface RunningHash {
  update(text: string): unknown;
  copy(): { digest(encoding: 'hex'): string };
  digest(encoding: 'hex'): string;
}

/** How a war went. */
export interface Replay {
  steps: number;
  events: number;
  /** Of all that happened, and of all that had happened by every 30 seconds of the war. */
  hash: string;
  checkpoints: string[];
}

/** Is this an object with keys, and not a list? */
const isPlainObject = (value: unknown): value is Record<string, unknown> =>
  Boolean(value) && typeof value === 'object' && !Array.isArray(value);

/**
 * The keys in order, without those that are empty: a field that is there from the start instead of from its first use is
 * no difference.
 */
function sortedWithoutEmpty(object: Record<string, unknown>) {
  const keys = Object.keys(object).filter((key) => object[key]);
  return Object.fromEntries(keys.sort().map((key) => [key, object[key]]));
}

/** A state as text that is the same for states that mean the same. */
const wholeState = (state: State) =>
  JSON.stringify(state, (_, value) => (isPlainObject(value) ? sortedWithoutEmpty(value) : value));

/** Chance for the orders of the pretend player. It is kept apart from the game's own, which it must not disturb. */
function dice(seed: number) {
  let number = seed;
  return () => {
    number = (number * 16807) % 2147483647;
    return number / 2147483647;
  };
}

/** A mission needs somebody in seat 0. This one takes the first card and sends most of the idle troops to a random place. */
function pretendToPlay(Sim: Game['Sim'], state: State, roll: () => number) {
  if (state.players[0].offer) Sim.choose(state, 0, 0);
  if (state.n % PLAYER_ORDERS_EVERY !== 0) return;
  const target = state.structs[Math.floor(roll() * state.structs.length)];
  const troops = state.troops.filter((troop) => troop.o === 0 && !troop.moving && roll() < 0.7);
  Sim.order(
    state,
    0,
    troops.map((troop) => troop.id),
    target.x,
    target.y,
  );
}

/** The war before its first step. */
function begin({ Sim, Campaign }: Game, war: War): State {
  if (war.mission !== undefined) {
    return Campaign.build(war.mission, { seed: war.seed, form: war.form, done: war.done });
  }
  return Sim.create({ players: war.players, seed: war.seed, human: false, teams: war.teams || null });
}

/** Plays a war to its end. `hash`: an empty one, as crypto.createHash('sha256') gives. */
export function replay(game: Game, war: War, hash: RunningHash): Replay {
  const { Sim, AI, Campaign } = game;
  const roll = dice(war.seed);
  const state = begin(game, war);
  const limit = war.mission ? MISSION_LIMIT : WAR_LIMIT;
  const checkpoints: string[] = [];
  let events = 0;

  while (state.over === null && state.n < limit) {
    Sim.step(state, STEP_SECONDS);
    AI.step(state, STEP_SECONDS, war.level);
    if (war.mission) {
      Campaign.step(state, STEP_SECONDS);
      pretendToPlay(Sim, state, roll);
    }

    for (const event of state.ev) hash.update(JSON.stringify(event));
    events += state.ev.length;
    state.ev.length = 0;

    if (state.n % FINGERPRINT_EVERY === 0) hash.update(String(Sim.mark(state)));
    if (state.n % WHOLE_STATE_EVERY === 0) hash.update(wholeState(state));
    if (state.n % CHECKPOINT_EVERY === 0) checkpoints.push(hash.copy().digest('hex'));
  }

  hash.update(wholeState(state));
  return { steps: state.n, events, hash: hash.digest('hex'), checkpoints };
}
