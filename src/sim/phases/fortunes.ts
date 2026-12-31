// What follows from how strong everyone is: the crown, the last stand, help in a duel, and when the endgame begins.
import { emit } from '../events.ts';
import { ally, strength } from '../players.ts';
import { NOBODY, RULES, tale } from '../rules.ts';
import type { PlayerId, State } from '../types.ts';
import { sieging } from './siege.ts';

/**
 * Compares how strong everyone is, and gives and takes what follows from it: the crown, last stands, and the spur of whoever is behind in a duel.
 * It also begins the endgame when that is due, and ends siege powers that have run out.
 */
export function judgeFortunes(s: State) {
  if (s.scripted) return; // the tutorial hands these out itself
  const might = s.players.map((p) => (p.alive ? strength(s, p.id) : 0));
  const top = Math.max(...might);
  const C = RULES.crown;
  const S = RULES.stand;
  const sides = new Set(s.players.filter((p) => p.alive).map((p) => p.team)).size;
  const F = RULES.final;
  if (
    F.on &&
    s.final === null &&
    !tale(s) &&
    sides > 1 &&
    s.t >= (sides === 2 ? F.from : F.late) * RULES.daySeconds
  ) {
    s.final = s.t;
    s.siegeAt = s.t + F.first;
    emit(s, 'final', {});
  }
  for (const p of s.players) {
    if (p.siege && !sieging(s, p.id)) {
      p.siege = 0;
      if (p.alive) emit(s, 'spent', { o: p.id });
    }
  }
  const o = might.indexOf(top);
  const against = (o: PlayerId) => Math.max(...might.filter((_, i) => !ally(s, i, o)));
  const next = against(o);
  const duel = sides === 2 && s.players.length === 2 && !tale(s);
  const many = sides > 2 || duel;
  const now =
    !C.on || !many || s.t < C.from ? NOBODY : top >= next * (o === s.crown ? C.keep : C.lead) ? o : NOBODY;
  if (now !== s.crown) {
    const was = s.crown;
    s.crown = now;
    emit(s, 'crown', { o: now, was });
  }
  for (const p of s.players) {
    p.spur =
      duel && p.alive && RULES.behind.on ? Math.min(RULES.behind.most, top / Math.max(1, might[p.id])) : 1;
  }
  for (const p of s.players) {
    const top = against(p.id); // a strong teammate does not make you outnumbered
    const last =
      p.alive && S.on && s.structs.reduce((n, b) => n + +(b.k === 'base' && b.o === p.id), 0) === 1;
    if (!last || might[p.id] >= top * S.until) p.stood = 0;
    const v =
      last &&
      might[p.id] < top * (p.stand ? S.until : S.under) &&
      (!p.stood || s.t - p.stood < S.days * RULES.daySeconds);
    if (v !== !!p.stand) {
      p.stand = v;
      if (v) p.stood = s.t;
      const b = s.structs.find((q) => q.k === 'base' && q.o === p.id);
      if (p.alive) emit(s, 'stand', { o: p.id, on: v, x: b!.x, y: b!.y }); // whoever is alive has a base
    }
  }
}
