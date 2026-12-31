// What follows from how strong everyone is: the crown, the last stand, help in a duel, and when the endgame begins.
import { emit } from '../events.ts';
import { ally, strength } from '../players.ts';
import { NOBODY, RULES, tale } from '../rules.ts';
import type { Player, PlayerId, State } from '../types.ts';
import { sieging } from './siege.ts';

/**
 * Compares how strong everyone is, and gives and takes what follows from it: the crown, last stands, and the spur of whoever is behind in a duel.
 * It also begins the endgame when that is due, and ends siege powers that have run out. Emits `final`, `spent`, `crown` and `stand`.
 */
export function judgeFortunes(s: State) {
  if (s.scripted) return; // the tutorial hands these out itself
  const strengths = s.players.map((player) => (player.alive ? strength(s, player.id) : 0));
  const sides = new Set(s.players.filter((player) => player.alive).map((player) => player.team)).size;
  const isDuel = sides === 2 && s.players.length === 2 && !tale(s);
  beginEndgameWhenDue(s, sides);
  endSpentSieges(s);
  passCrown(s, strengths, sides > 2 || isDuel);
  spurOn(s, strengths, isDuel);
  for (const player of s.players) judgeLastStand(s, player, strengths);
}

/** The strength of the strongest rival of a player. A strong teammate does not make you outnumbered. */
const strongestAgainst = (s: State, strengths: number[], id: PlayerId) =>
  Math.max(...strengths.filter((_, other) => !ally(s, other, id)));

/** Begins the endgame once `sides`, those still in the war, have fought for long enough. */
function beginEndgameWhenDue(s: State, sides: number) {
  const rules = RULES.final;
  if (!rules.on || s.final !== null || tale(s) || sides <= 1) return;
  const days = sides === 2 ? rules.from : rules.late;
  if (s.t < days * RULES.daySeconds) return;
  s.final = s.t;
  s.siegeAt = s.t + rules.first;
  emit(s, 'final', {});
}

/** Takes away siege powers that have run out. */
function endSpentSieges(s: State) {
  for (const player of s.players) {
    if (!player.siege || sieging(s, player.id)) continue;
    player.siege = 0;
    if (player.alive) emit(s, 'spent', { o: player.id });
  }
}

/** Gives the crown to whoever deserves it now. `isContest`: this is a war in which there is one. */
function passCrown(s: State, strengths: number[], isContest: boolean) {
  const bearer = isContest ? whoDeservesCrown(s, strengths) : NOBODY;
  if (bearer === s.crown) return;
  const was = s.crown;
  s.crown = bearer;
  emit(s, 'crown', { o: bearer, was });
}

/** Who is so much the strongest as to wear the crown, or `NOBODY`. Keeping it takes less of a lead than getting it. */
function whoDeservesCrown(s: State, strengths: number[]): PlayerId {
  if (!RULES.crown.on || s.t < RULES.crown.from) return NOBODY;
  const most = Math.max(...strengths);
  const strongest = strengths.indexOf(most);
  const lead = strongest === s.crown ? RULES.crown.keep : RULES.crown.lead;
  return most >= strongestAgainst(s, strengths, strongest) * lead ? strongest : NOBODY;
}

/** Sets how much faster everyone trains: in a duel by as much as the other is stronger, up to a limit, and otherwise not at all. */
function spurOn(s: State, strengths: number[], isDuel: boolean) {
  const most = Math.max(...strengths);
  for (const player of s.players) {
    player.spur =
      isDuel && player.alive && RULES.behind.on
        ? Math.min(RULES.behind.most, most / Math.max(1, strengths[player.id]))
        : 1;
  }
}

/** Begins or ends the last stand of a player. */
function judgeLastStand(s: State, player: Player, strengths: number[]) {
  const rules = RULES.stand;
  const own = strengths[player.id];
  const rival = strongestAgainst(s, strengths, player.id);
  const isAtLastBase = player.alive && rules.on && countBases(s, player.id) === 1;
  if (!isAtLastBase || own >= rival * rules.until) player.stood = 0; // they are due another
  const stands =
    isAtLastBase &&
    own < rival * (player.stand ? rules.until : rules.under) &&
    (!player.stood || s.t - player.stood < rules.days * RULES.daySeconds);
  if (stands === !!player.stand) return;
  player.stand = stands;
  if (stands) player.stood = s.t;
  if (!player.alive) return;
  const base = s.structs.find((struct) => struct.k === 'base' && struct.o === player.id)!; // whoever is alive has one
  emit(s, 'stand', { o: player.id, on: stands, x: base.x, y: base.y });
}

/** How many bases a player has. */
const countBases = (s: State, owner: PlayerId) =>
  s.structs.reduce((n, struct) => n + +(struct.k === 'base' && struct.o === owner), 0);
