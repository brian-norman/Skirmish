// Copies of the war: what we give away and keep, and whether one that comes from outside can be used.
import type { Era, OpenWar, Shot, Turn } from '../protocol.ts';
import type { SavedState, State, TeamId } from '../sim/types.ts';
import { isCount, isStepCount, isWholeNumber, lettersIn } from './checks.ts';
import { COLORS } from './limits.ts';
import { parts } from './parts.ts';
import { teamsOf } from './settings.ts';
import type { OnlineWar } from './types.ts';
import { loseTouch, seatsIn } from './war.ts';

/** The longest log that is sent to open a war again, in letters. The relay takes no larger war (`LONGEST_WAR` in messages.ts). */
const LONGEST_LOG = 2e5;
/** How deep a state may be nested. */
const DEEPEST = 8;
/** The sides of a map, in map units. sim.ts sets memory aside by its size. */
const SMALLEST_MAP = 100;
const LARGEST_MAP = 20000;

const LISTS = [
  ...(['players', 'troops', 'structs', 'walls', 'river', 'woods'] as const),
  ...(['hills', 'bridges', 'coast', 'lakes', 'drops', 'bombs'] as const),
] as const;
const NUMBERS = ['w', 'h', 't', 'n', 'day', 'rng'] as const;
const PLAYER_NUMBERS = ['kills', 'lost', 'taken'] as const;
const INVENTORY_NUMBERS = ['barracks', 'castle', 'wall'] as const;

/** Our copy of the war, for others and for coming back. `state`: the war itself. */
export const shotOf = (war: OnlineWar, state: State): Shot => ({
  s: { ...state, ev: [] },
  at: war.at,
  sub: war.stepsDone,
  recv: war.recv,
  hist: war.log.filter(([turn]) => turn > war.at),
  eras: war.eras,
  done: war.done,
  gone: [...war.gone],
});

/** What the relay needs to open this war again, with every command after a turn, or from the last one on if those are too many. */
export function openingOf(war: OnlineWar, after: Turn): OpenWar {
  let low = Math.max(after, war.floor);
  let log = war.log.filter(([turn]) => turn > low);
  if (lettersIn(log) > LONGEST_LOG) {
    low = war.recv;
    log = [];
  }
  return {
    w: war.id,
    go: war.settings,
    seats: war.settings.seats.map(([id]) => id),
    turn: war.recv,
    low,
    log,
    done: war.done,
    gone: [...war.gone],
    eras: war.eras,
  };
}

/** Is there nothing in this but numbers, plain words and lists and objects of them? Some of a state ends up on the page. */
export function isPlain(value: unknown, depth = 0): boolean {
  if (value === null || typeof value === 'boolean' || typeof value === 'number') return true;
  if (typeof value === 'string') return /^\w{0,20}$/.test(value);
  if (typeof value !== 'object' || depth >= DEEPEST) return false;
  return Object.entries(value).every(
    ([key, field]) => /^\w{1,20}$/.test(key) && key !== '__proto__' && isPlain(field, depth + 1),
  );
}

/** Is this a player of the war we are in, on their seat and in their team? */
function isPlayer(
  player: SavedState['players'][number],
  seat: number,
  teams: TeamId[] | null,
  count: number,
) {
  return (
    player?.id === seat &&
    player.team === (teams ? teams[seat] : seat) &&
    isWholeNumber(player.color, 0, COLORS - 1) &&
    isWholeNumber(player.by ?? -1, -1, count - 1) &&
    PLAYER_NUMBERS.every((key) => Number.isFinite(player[key])) &&
    INVENTORY_NUMBERS.every((key) => Number.isFinite(player.inv?.[key]))
  );
}

/** Is this the state of a war with these players? `state` is only what it claims to be. */
function isStateOf(war: OnlineWar, state: SavedState): boolean {
  const teams = teamsOf(war.settings);
  const count = war.settings.seats.length + war.settings.bots;
  return (
    isPlain(state) &&
    !state.mission &&
    !state.scripted &&
    LISTS.every((key) => Array.isArray(state[key])) &&
    NUMBERS.every((key) => Number.isFinite(state[key])) &&
    [state.w, state.h].every((side) => side >= SMALLEST_MAP && side <= LARGEST_MAP) &&
    state.players.length === count &&
    !state.teams === !teams &&
    state.players.every((player, seat) => isPlayer(player, seat, teams, count))
  );
}

/** Is this an era, with a name and the turn it began? */
const isEra = (era: Era): boolean => Array.isArray(era) && typeof era[0] === 'string' && isCount(era[1]);

/**
 * Is this a copy of the war we are in: the right shape, plain words, real numbers? Never trust one that came from outside, from another player or out
 * of the browser's storage. It can be anything: its type is only what it claims to be, and even that there is something is looked at.
 *
 * Trusted: what is in the commands of `hist`, of which only is looked at that each is a list. `Sim.apply` checks what they say, but `playCommand` uses
 * their seats as they are. And everything in the state that is not named here.
 */
export function isCopyOf(war: OnlineWar, copy: Shot | null | undefined): copy is Shot {
  if (!copy?.s || !isStateOf(war, copy.s)) return false;
  const seatCount = war.settings.seats.length;
  return (
    isCount(copy.at) &&
    isCount(copy.recv) &&
    copy.recv >= copy.at &&
    isStepCount(copy.sub) &&
    Array.isArray(copy.hist) &&
    copy.hist.every(Array.isArray) &&
    Array.isArray(copy.done) &&
    copy.done.length === seatCount &&
    copy.done.every(isCount) &&
    Array.isArray(copy.gone) &&
    Array.isArray(copy.eras) &&
    copy.eras.every(isEra)
  );
}

/** Goes on from a copy that `isCopyOf` has looked at. From there the relay can bring us up to date. Returns the war itself. */
export function loadCopy(war: OnlineWar, copy: Shot): State {
  const state = parts.Sim.fit(copy.s);
  war.s = state;
  state.ev = [];
  war.at = copy.at;
  war.stepsDone = copy.sub;
  war.recv = copy.recv;
  war.floor = copy.at;
  war.log = copy.hist;
  war.eras = copy.eras;
  war.done = copy.done;
  war.gone = seatsIn(war, copy.gone);
  war.unplayed = 0;
  war.running = false;
  war.q = [];
  war.lastNumber = copy.done[war.seat];
  war.mark = null;
  war.back = null;
  loseTouch(war);
  return state;
}
