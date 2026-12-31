// Plays one war between computers, and returns what is kept of it.
import type { Piece, Player, State } from '../../../src/sim/types.ts';
import { mean, type TableRecord, type WarRecord } from '../metrics.ts';
import { STEP_SECONDS } from '../playing.ts';
import { Kit, Watcher, type Memory, type Strategy } from '../strategies.ts';
import { isSampleDue, Recorder } from './recorder.ts';
import { gameWith, mindOfPlan, type Game, type RuleSet } from './rule-sets.ts';
import { SUITES, type SuiteName } from './suites.ts';

/** A war that is not over by then never ends. */
const LAST_DAY = 25;

/** Which war to play. */
export interface WarJob {
  rules: RuleSet;
  players: number;
  level: string;
  /** Which of its kind. The map follows from it. */
  index: number;
  suite?: SuiteName | undefined;
}
/** A war between plans. */
export interface TableJob extends WarJob {
  /** The plan of each seat. */
  seats: string[];
  key: string;
}

/** Somebody who follows a plan. */
interface Follower {
  plan: Strategy;
  kit: Kit;
  memory: Memory;
  /** Seconds until the plan is asked again. */
  wait: number;
}

/** Wars of the same number have the same seed, so that rules are compared on the same maps. */
const seedOf = (index: number) => 500 + index * 31;

/** A new war on the map of this job. `minds`: the mind of each seat, or null for the ordinary computer. */
function begin({ Sim }: Game, { players, index, rules }: WarJob, minds: (string | null)[] | null) {
  const s = Sim.create({ players, seed: seedOf(index), human: false, shape: rules.shape });
  minds?.forEach((mind, i) => {
    if (mind) s.players[i].mind = mind;
  });
  return s;
}

/** Seconds to walk from a base to the nearest other, on average. */
function walkBetweenBases({ Sim }: Game, s: State) {
  const bases = s.structs.filter((struct) => struct.k === 'base');
  const nearest = bases.map((base) => {
    const others = bases.filter((other) => other !== base);
    return Math.min(...others.map((other) => Sim.quickest(s, base.x, base.y, other.x, other.y).cost));
  });
  return Math.round((mean(nearest) / Sim.RULES.troop.speed) * 10) / 10;
}

/** Lets those with a plan follow it. Returns the pieces that the computer must not see for a moment, as only the plan may place them. */
function followPlans({ Sim, AI }: Game, s: State, followers: Follower[], level: string) {
  const hidden: [player: Player, piece: Piece, count: number][] = [];
  for (const follower of followers) {
    const { plan, kit, memory } = follower;
    const { me } = kit;
    if (!me.alive || s.over !== null) continue;
    if (me.offer && plan.pick) Sim.choose(s, me.id, plan.pick(kit));
    follower.wait -= STEP_SECONDS;
    if (follower.wait <= 0) {
      follower.wait = AI.LEVELS[level].think * (0.8 + Sim.rnd(s) * 0.4);
      plan.plan?.(kit, memory);
    }
    for (const piece of plan.keeps || []) {
      hidden.push([me, piece, me.inv[piece]]);
      me.inv[piece] = 0;
    }
  }
  return hidden;
}

/** Plays a war to its end, or to the last day. */
function playThrough(game: Game, s: State, level: string, followers: Follower[] = []) {
  const { Sim, AI, mod } = game;
  const recorder = new Recorder(s);
  const watcher = new Watcher(Sim, s);
  mod.start?.(s);
  while (s.over === null && s.day < LAST_DAY) {
    Sim.step(s, STEP_SECONDS);
    const hidden = followPlans(game, s, followers, level);
    AI.step(s, STEP_SECONDS, level);
    for (const [player, piece, count] of hidden) player.inv[piece] += count;
    mod.tick?.(s);
    for (const event of s.ev) {
      watcher.event(event);
      recorder.event(event);
    }
    s.ev.length = 0;
    recorder.step();
    if (isSampleDue(s)) {
      watcher.look();
      recorder.sample();
    }
  }
  recorder.end();
  const result = { winner: s.over, minutes: Math.round(s.t / 0.6) / 100, deeds: watcher.deeds() };
  return { result, written: recorder.written };
}

/** Plays an ordinary war, or one between the ways of playing in a suite. */
export function playWar(job: WarJob): WarRecord {
  const { players, index, level, suite } = job;
  const game = gameWith(job.rules);
  const seats = suite ? SUITES[suite].seats(players, index) : null;
  const s = begin(game, job, seats);
  const walk = walkBetweenBases(game, s);
  const { result, written } = playThrough(game, s, level);
  return { index, players, seed: seedOf(index), place: s.place, seats, walk, ...result, ...written };
}

/** Plays a war between plans. */
export function playTable(job: TableJob): TableRecord {
  const { players, index, level, seats, key } = job;
  const game = gameWith(job.rules);
  const s = begin(game, job, seats.map(mindOfPlan));
  const followers = seats.map((id, i): Follower => ({
    plan: game.plans[id],
    kit: new Kit(game.Sim, s, s.players[i]),
    memory: {},
    wait: 1 + i / players,
  }));
  return { key, index, seats, ...playThrough(game, s, level, followers).result };
}

/** Plays whichever of the two it is. */
export const playJob = (job: WarJob | TableJob) => ('key' in job ? playTable(job) : playWar(job));
