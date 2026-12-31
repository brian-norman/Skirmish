// How one computer plays: a temper is dealt here, and its mind and its temper are laid over its level.
import * as Sim from '../sim.ts';
import type { Piece, Player, State } from '../sim/types.ts';
import { LEVELS } from './levels.ts';
import { MINDS } from './minds.ts';
import { TEMPERS } from './tempers.ts';
import type { Brain, Taste, Temper } from './types.ts';

/** The most that a temper can take off the guard at each base. */
const GUARD_SPARED = 6;
/** The largest share of its free troops that a temper can make it send. */
const LARGEST_SHARE = 0.95;
/** How far from 1 the sharpness is that plays like easy on one side, and like hard on the other. */
const SHARPNESS_SPAN = 0.3;

/** The temper that a player has been dealt. None if they have none, or one that this version does not know. */
const temperOf = (player: Player): Temper | undefined =>
  player.temper !== undefined && Object.hasOwn(TEMPERS, player.temper) ? TEMPERS[player.temper] : undefined;

/** Whether a player is a character, whose mind says it all. A mind that has a `temper` is a whole level, as the lab has them. */
const isCharacter = (player: Player) => !!player.mind && !MINDS[player.mind]?.temper;

/** Deals a temper to a computer that has none and is no character, one nobody else has if there is any left. */
export function dealTemper(s: State, player: Player) {
  if (isCharacter(player) || temperOf(player)) return;
  const all = Object.keys(TEMPERS);
  const left = all.filter((temper) => !s.players.some((other) => other.temper === temper));
  const from = left.length ? left : all;
  player.temper = from[Math.floor(Sim.rnd(s) * from.length)];
}

/** What everyone at this level goes by in this war. The campaign, the first war and the practice map have settings of their own. */
export function settingsFor(s: State, level: string): Brain {
  if (Sim.tale(s) || s.coach || s.scripted) return { ...LEVELS[level], ...LEVELS[level].mission };
  if (s.mission) return { ...LEVELS[level], ...LEVELS[level].real };
  return LEVELS[level];
}

/** The same settings with a temper laid over them. */
export function withTemper(settings: Brain, temper: Temper): Brain {
  const want: Taste = { ...settings.want };
  for (const [piece, more] of Object.entries(temper.want ?? {}) as [Piece, number][]) {
    want[piece] = (want[piece] || 0) + more;
  }
  const brain = {
    ...settings,
    likes: temper.likes,
    sly: temper.sly,
    mass: temper.mass ?? settings.mass,
    saves: temper.saves,
    lay: temper.lay,
    act: temper.act,
    first: temper.first,
    shy: temper.shy,
    raids: temper.raids,
    near: temper.near,
    haul: temper.haul,
    rob: temper.rob,
    want,
  };
  for (const name of ['nerve', 'share', 'fronts', 'lurk', 'loot'] as const) {
    const times = temper[name];
    if (times !== undefined) brain[name] = (settings[name] || 0) * times;
  }
  if (temper.guard) {
    brain.guard = Math.max(settings.guard - GUARD_SPARED, Math.round(settings.guard * temper.guard));
  }
  brain.firstRaid = settings.firstRaid * (temper.early ?? 1) + (temper.from || 0);
  brain.share = Math.min(LARGEST_SHARE, brain.share);
  return brain;
}

/** The same settings for a campaign foe of this sharpness: 1 thinks like normal, 1.3 like hard, 0.7 like easy, and anything between. */
export function withSharpness(settings: Brain, sharpness: number): Brain {
  const { easy, hard } = LEVELS;
  const normal = { ...LEVELS.normal, ...LEVELS.normal.mission };
  const lean = Math.max(-1, Math.min(1, (sharpness - 1) / SHARPNESS_SPAN));
  const other = lean < 0 ? easy : { ...hard, ...hard.mission };
  const brain = { ...settings };
  for (const name of ['think', 'aim', 'crowd'] as const) {
    brain[name] = normal[name] + (other[name] - normal[name]) * Math.abs(lean);
  }
  return brain;
}

/** Lays a player's mind and temper over the settings of everyone. */
export function brainOf(s: State, player: Player, settings: Brain): Brain {
  let brain = settings;
  if (player.mind) {
    // In a `real` mission everyone plays by their temper.
    const mind = s.mission?.real ? undefined : MINDS[player.mind];
    brain = { ...withSharpness(settings, player.sharp || 1), ...mind };
  }
  const temper = settings.temper ? temperOf(player) : undefined;
  return temper ? withTemper(brain, temper) : brain;
}
