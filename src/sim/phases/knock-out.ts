// Leaving the war, beaten or by giving up, and winning it when nobody else is left.
import { cache } from '../cache.ts';
import { emit } from '../events.ts';
import { ally, strength } from '../players.ts';
import { NOBODY } from '../rules.ts';
import type { PlayerId, State, Struct } from '../types.ts';

// Losing your last base ends you: outposts go grey for anyone to take, walls fall, troops scatter.
function knockOut(s: State, who: PlayerId, by: PlayerId, at: Struct) {
  const p = s.players[who];
  p.alive = p.stand = false;
  p.place = 1 + s.players.filter((q) => q.alive).length;
  p.siege = 0;
  p.by = p.gave ? NOBODY : by;
  if (s.crown === who) s.crown = NOBODY;
  p.offer = null;
  p.rubble = [];
  p.inv = { barracks: 0, castle: 0, wall: 0, strike: 0 };
  for (const b of s.structs) {
    if (b.o === who) {
      b.o = NOBODY;
      b.spawn = 0;
    }
    if (b.capBy === who) {
      b.capBy = NOBODY;
      b.cap = 0;
    }
    if (b.capBy === b.o) {
      b.capBy = NOBODY;
      b.cap = 0;
    }
  }
  for (const t of s.troops) if (t.o === who) emit(s, 'die', { x: t.x, y: t.y, o: who });
  s.troops = s.troops.filter((t) => t.o !== who);
  s.walls = s.walls.filter((w) => w.o !== who);
  cache(s).walls = null;
  emit(s, 'out', { who, by, x: at.x, y: at.y, gave: !!p.gave });
  // One player, or one team, is left. s.over names one of the winners: ask ally() who else won.
  const left = s.players.filter((q) => q.alive);
  if (left.every((q) => ally(s, q.id, left[0].id))) {
    s.over = left[0].id;
    emit(s, 'over', { who: s.over });
  }
}

// Giving up is only for the endgame. In a team the others fight on, and what was theirs goes grey.
function concede(s: State, pid: PlayerId) {
  const p = s.players[pid];
  const b = s.structs.find((q) => q.k === 'base' && q.o === pid);
  if (s.over !== null || s.final === null || !p.alive || !b) return null;
  const by = s.players
    .filter((q) => q.alive && !ally(s, q.id, pid))
    .sort((a, c) => strength(s, c.id) - strength(s, a.id) || a.id - c.id)[0].id;
  p.gave = true;
  knockOut(s, pid, by, b);
  return true;
}

export { knockOut, concede };
