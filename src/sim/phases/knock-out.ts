// Leaving the war, beaten or by giving up, and winning it when nobody else is left.
import { cacheOf } from '../cache.ts';
import { emit } from '../events.ts';
import { ally, strength } from '../players.ts';
import { NOBODY } from '../rules.ts';
import type { Player, PlayerId, State, Struct } from '../types.ts';

/**
 * Losing your last base ends you: outposts go grey for anyone to take, walls fall, troops scatter. `by` took the base `at`, or is the strongest rival
 * of whoever gave up. Emits a `die` for each troop, `out`, and `over` when that ends the war.
 */
export function knockOut(s: State, who: PlayerId, by: PlayerId, at: Struct) {
  const loser = s.players[who];
  retire(s, loser, by);
  freeBuildings(s, who);
  for (const troop of s.troops) if (troop.o === who) emit(s, 'die', { x: troop.x, y: troop.y, o: who });
  s.troops = s.troops.filter((troop) => troop.o !== who);
  s.walls = s.walls.filter((wall) => wall.o !== who);
  cacheOf(s).walls = null;
  emit(s, 'out', { who, by, x: at.x, y: at.y, gave: !!loser.gave });
  endWarIfWon(s);
}

/** Takes a player out of the war, with all they had or were promised. `by` is as in `knockOut`. */
function retire(s: State, loser: Player, by: PlayerId) {
  loser.alive = false;
  loser.stand = false;
  loser.place = 1 + s.players.filter((player) => player.alive).length;
  loser.siege = 0;
  loser.by = loser.gave ? NOBODY : by;
  if (s.crown === loser.id) s.crown = NOBODY;
  loser.offer = null;
  loser.rubble = [];
  loser.inv = { barracks: 0, castle: 0, wall: 0, strike: 0 };
}

/** Turns the buildings of a player grey, and ends the takeovers they had begun. */
function freeBuildings(s: State, who: PlayerId) {
  for (const struct of s.structs) {
    if (struct.o === who) {
      struct.o = NOBODY;
      struct.spawn = 0;
    }
    if (struct.capBy === who || struct.capBy === struct.o) {
      struct.capBy = NOBODY;
      struct.cap = 0;
    }
  }
}

/** Ends the war when one player, or one team, is left. s.over names one of the winners: ask ally() who else won. */
function endWarIfWon(s: State) {
  const left = s.players.filter((player) => player.alive);
  if (left.every((player) => ally(s, player.id, left[0].id))) {
    s.over = left[0].id;
    emit(s, 'over', { who: s.over });
  }
}

/**
 * Giving up is only for the endgame. In a team the others fight on, and what was theirs goes grey. Returns true, or null when it is refused: before the
 * endgame, after the war, or without a base.
 */
export function concede(s: State, pid: PlayerId) {
  const player = s.players[pid];
  const base = s.structs.find((struct) => struct.k === 'base' && struct.o === pid);
  if (s.over !== null || s.final === null || !player.alive || !base) return null;
  const strongestRival = s.players
    .filter((other) => other.alive && !ally(s, other.id, pid))
    .sort((a, b) => strength(s, b.id) - strength(s, a.id) || a.id - b.id)[0].id;
  player.gave = true;
  knockOut(s, pid, strongestRival, base);
  return true;
}
