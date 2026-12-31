// Which game to play: the files of a commit or of now, with rules changed by --set or added by --mod. Every set of rules gets a folder of its
// own in .lab, with a copy of the game and the wars that were played with it (war-store.ts).
import fs from 'node:fs';
import path from 'node:path';
import type { ShapeName, State } from '../../../src/sim/types.ts';
import { listOf, setDeep, valueAt } from '../options.ts';
import { playable, type Strategy } from '../strategies.ts';
import { hashOf, load, loadScript, put, sourcesOf, type GameModules } from '../versions.ts';
import { mindsOf } from './suites.ts';

const HOME = path.join(import.meta.dirname, '../.lab');
/** To be raised when what is kept of a war changes. */
const FORM = 3;
/** What decides how a war goes and what is kept of it, besides the game. When one of these changes, all wars are played again. */
const PLAYED_BY = ['./play-war.ts', './recorder.ts', './suites.ts', '../strategies/watcher.ts'];

/** What to play by. It is plain data, so that it can be handed to another thread. */
export interface RuleSet {
  /** The same for the same rules, and for no others. */
  key: string;
  /** Where the copy of the game is, and the wars. */
  folder: string;
  shape: ShapeName | undefined;
  /** Rules with another value. */
  settings: [name: string, value: unknown][];
  /** The file of --mod. */
  mod: string | null;
  /** What to call it. */
  name: string;
}
/** Rules that do not exist yet, as a file for --mod makes them. */
interface Mod {
  start?(s: State): void;
  tick?(s: State): void;
  strategies?: Strategy[];
}
/** The game under a set of rules. */
export interface Game {
  Sim: GameModules['sim'];
  AI: GameModules['ai'];
  mod: Mod;
  /** The strategies there are under these rules, by their id. */
  plans: Record<string, Strategy>;
}

interface Asked {
  /** The commit, or nothing for the files as they are now. */
  ref?: string;
  set?: string;
  mod?: string;
  shape?: string;
}

/** The mind of a computer that follows this plan. */
export const mindOfPlan = (id: string) => `~${id}`;

/** What is in a file. */
const textOf = (file: string) => fs.readFileSync(file, 'utf8');

/** Reads `crown.lead=1.1`. */
function readSetting(setting: string): [string, unknown] {
  const [name, value] = setting.split('=');
  return [name.trim(), JSON.parse(value)];
}

/** Makes a set of rules ready to play by. Throws when the game cannot be compared, or has no such rule. */
export function ruleSet({ ref, set = '', mod, shape }: Asked = {}): RuleSet {
  const files = sourcesOf(ref);
  const settings = listOf(set).map(readSetting);
  const modFile = mod ? path.resolve(mod) : null;
  const key = hashOf(
    FORM,
    JSON.stringify(files),
    JSON.stringify(settings),
    modFile ? textOf(modFile) : '',
    ...PLAYED_BY.map((file) => textOf(path.join(import.meta.dirname, file))),
    shape || '',
  );
  const folder = path.join(HOME, key);
  put(files, folder);
  if (!load(folder, 'ai').MINDS) {
    throw new Error(
      `${ref || 'this game'} is too old to compare with. If you meant the latest main, use origin/main`,
    );
  }
  const { RULES } = load(folder, 'sim');
  for (const [name] of settings) {
    if (valueAt(RULES, name.split('.')) === undefined) throw new Error(`no rule called ${name}`);
  }
  const name = [ref || 'now', set, mod && path.basename(mod), shape && `only ${shape}`]
    .filter(Boolean)
    .join(' + ');
  // Whatever was typed. A shape that does not exist fails when a map is made.
  return { key, folder, shape: shape as ShapeName | undefined, settings, mod: modFile, name };
}

const games = new Map<string, Game>();

/** A copy of the game to itself, so that two sets of rules can never leak into each other. */
export function gameWith(rules: RuleSet): Game {
  const before = games.get(rules.key);
  if (before) return before;
  const Sim = load(rules.folder, 'sim');
  const AI = load(rules.folder, 'ai');
  for (const [name, value] of rules.settings) setDeep(Sim.RULES, name, value);
  // It exports a function that is given the game.
  const makeMod = rules.mod ? (loadScript(rules.mod) as (...game: [typeof Sim, typeof AI]) => Mod) : null;
  const mod = makeMod?.(Sim, AI) ?? {};
  const plans = Object.fromEntries(playable(Sim.RULES, mod.strategies).map((plan) => [plan.id, plan]));
  // `posts`: the limit that normal has on barracks is not for those laid over it.
  for (const [name, mind] of Object.entries(mindsOf(AI))) AI.MINDS[name] = { posts: undefined, ...mind };
  for (const [id, { mind }] of Object.entries(plans)) {
    AI.MINDS[mindOfPlan(id)] = { posts: undefined, ...mind };
  }
  const game = { Sim, AI, mod, plans };
  games.set(rules.key, game);
  return game;
}
