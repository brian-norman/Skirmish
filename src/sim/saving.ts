// Wars that were saved or sent: bringing old ones up to date, and telling whether two copies are alike.
import { ashore } from './ground/deep-water.ts';
import { NOBODY, RULES } from './rules.ts';
import type { SavedState, State } from './types.ts';
import { SHAPES } from './world/countries.ts';

/** The pieces by the number that `mark` counts them as. */
const PIECE_ORDER = ['barracks', 'castle', 'wall', 'strike'];

/** A short fingerprint of a state, to notice if two players ever drift apart. */
export function mark(s: State): number {
  let h = s.rng ^ s.n;
  const f = (v: number) => {
    h = Math.imul(h ^ Math.round(v * 1000), 16777619);
  };
  for (const t of s.troops) {
    f(t.x);
    f(t.y);
    f(t.o);
  }
  for (const w of s.walls) f(w.hp);
  for (const b of s.structs) {
    f(b.o);
    f(b.cap);
  }
  for (const d of s.drops) {
    f(d.x);
    f(d.cap);
  }
  for (const l of [s.woods, s.hills, s.bridges, s.coast, ...s.lakes]) {
    for (const c of l) for (const v of c) f(v);
  }
  f(s.crown);
  for (const k of s.morrow || []) f(PIECE_ORDER.indexOf(k));
  for (const p of s.players) {
    f(p.team);
    f(p.stand ? 1 : 0);
    f(p.rubble?.length || 0);
    f(p.siege || 0);
    f(p.spur);
    f(p.temper ? p.temper.charCodeAt(0) * 16 + p.temper.length : 0);
    f(p.grudge ?? -1);
    f(p.plans?.length || 0);
  }
  f(s.final ?? -1);
  f(s.siegeAt || 0);
  return h >>> 0;
}

/**
 * Brings a saved war up to date, in place, and returns it: one saved before drops, forests and hills, or lakes and coasts, existed, or while
 * there were still boats.
 */
export function fit(s: SavedState): State {
  s.coast ||= [];
  s.lakes ||= [];
  s.woods ||= [];
  s.hills ||= [];
  s.bridges ||= [];
  s.drops ||= [];
  s.bombs ||= [];
  s.nextDrop ??= s.t + RULES.supply.first;
  s.crown ??= NOBODY;
  s.morrow ??= null;
  s.final ??= null;
  s.siegeAt ??= 0;
  for (const p of s.players) {
    p.team ??= p.id as number; // everyone on a side of their own
    p.inv.strike ||= 0;
    p.rubble ||= [];
    p.spur ??= 1;
    p.by ??= NOBODY;
  }
  return removeRetired(s as State); // everything that can be missing from a `SavedState` is there now
}

/** Takes out of a saved war what the game no longer has: kinds of building, shapes of country, and boats, whose passengers go ashore. */
function removeRetired(s: State) {
  s.structs = s.structs.filter((b) => RULES[b.k]);
  if (s.place && !SHAPES[s.place[0]]) s.place[0] = 'mere';
  for (const t of s.troops) {
    if (t.sail !== undefined) {
      if (t.sail || t.wp?.some((w) => w[3])) {
        [t.x, t.y] = ashore(s, t.x, t.y);
        t.px = t.x;
        t.py = t.y;
        t.wp = null;
      }
      delete t.sail;
    }
  }
  return s;
}
