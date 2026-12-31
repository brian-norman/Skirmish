// The orders that the computer gives its troops each time it thinks, the most urgent first.
import * as Sim from '../sim.ts';
import { ally, rnd, RULES } from '../sim.ts';
import { followUpAttacks, setOut } from './attacks.ts';
import { goForWagon } from './crates.ts';
import { lengthOf, nearestCircle } from './places.ts';
import { raidOutposts } from './temper-orders.ts';
import type { Drop, Player, PlayerId, State, Struct, Troop } from '../sim/types.ts';
import type { Brain, Knowledge } from './types.ts';

export function giveOrders(s: State, p: Player, L: Brain) {
  const seen = s.troops.filter((t) => !Sim.hidden(s, t, p.id));
  const near = (x: number, y: number, r: number, f: (t: Troop) => boolean) =>
    seen.filter((t) => f(t) && lengthOf(t.x - x, t.y - y) < r);
  const foe = (t: { o: PlayerId }) => !ally(s, t.o, p.id);
  const mine = s.structs.filter((b) => b.o === p.id);
  const others = s.structs.filter(foe);
  const theirs = seen.filter(foe);
  const foes = (x: number, y: number, r: number) => {
    let n = 0;
    const q = r * r;
    for (let i = 0; i < theirs.length; i++) {
      const t = theirs[i];
      const u = t.x - x;
      const v = t.y - y;
      if (u * u + v * v < q) n++;
    }
    return n;
  };
  const siege = Sim.sieging(s, p.id); // a day in which walls hardly matter is a day to go for a base
  const steep = (b: Struct) =>
    (s.structs.some(
      (c) =>
        c.k === 'castle' &&
        c.o >= 0 &&
        ally(s, c.o, b.o) &&
        lengthOf(c.x - b.x, c.y - b.y) < RULES.castle.aura,
    ) ||
    (b.k === 'base' && b.o >= 0 && s.players[b.o].stand) ||
    Sim.height(s, b.x, b.y) > 0
      ? 1.5
      : 1) * (siege ? 0.75 : 1);
  const sent = p.plans?.length ? followUpAttacks(s, p, L, mine, foes) : null;
  if (L.grudge > 1) {
    for (const id of p.had || []) {
      const b = s.structs.find((b) => b.id === id);
      if (b && b.o >= 0 && !ally(s, b.o, p.id)) p.grudge = b.o;
    }
    p.had = mine.map((b) => b.id);
  } // whoever took something of ours will hear from us
  // Free hands: standing still, and not busy taking a building.
  let free = s.troops.filter(
    (t) =>
      t.o === p.id &&
      !t.moving &&
      !sent?.has(t.id) &&
      !others.some((b) => b.capBy === p.id && lengthOf(b.x - t.x, b.y - t.y) < RULES[b.k].attackRadius) &&
      !s.drops.some((d) => lengthOf(d.x - t.x, d.y - t.y) < Sim.ringOf(d)),
  );
  if (rnd(s) < 0.9) free = free.filter((t) => t.land !== Sim.WOOD); // whoever lies in wait stays there a while
  const closest = (x: number, y: number, n: number) => {
    free.sort((a, b) => lengthOf(a.x - x, a.y - y) - lengthOf(b.x - x, b.y - y));
    return free.splice(0, n).map((t) => t.id);
  };

  const bound = (t: Troop, x: number, y: number, r: number) => t.moving && lengthOf(t.tx - x, t.ty - y) < r; // on the way there
  for (const b of mine) {
    if (L.shy && b.k !== 'base') continue;
    const n = foes(b.x, b.y, 190);
    if (!n) continue;
    const here = s.troops.filter(
      (t) => t.o === p.id && (lengthOf(t.x - b.x, t.y - b.y) < 90 || (L.tally && bound(t, b.x, b.y, 90))),
    ).length;
    const need = Math.ceil(n * (L.alarm || 1.4)) + 2 - here;
    if (need > 0) Sim.order(s, p.id, closest(b.x, b.y, need + (b.k === 'base' ? 6 : 0)), b.x, b.y);
    else free = free.filter((t) => lengthOf(t.x - b.x, t.y - b.y) > 90);
  }
  // A teammate whose base is in trouble gets whatever help their own people there lack.
  if (s.teams) {
    for (const b of s.structs) {
      if (b.k === 'base' && b.o !== p.id && ally(s, b.o, p.id)) {
        const n = foes(b.x, b.y, 190);
        const need = Math.ceil(n * 1.2) + 2 - near(b.x, b.y, 190, (t) => !foe(t)).length;
        if (
          n &&
          need > 0 &&
          free.length >= L.guard + 4 &&
          !s.troops.some((t) => t.o === p.id && t.moving && lengthOf(t.tx - b.x, t.ty - b.y) < 90)
        ) {
          Sim.order(s, p.id, closest(b.x, b.y, Math.min(need, free.length - L.guard)), b.x, b.y);
        }
      }
    }
  }
  const rush = (d: Drop, r: number) => {
    let n = 0;
    for (const t of theirs) {
      if (lengthOf(t.x - d.x, t.y - d.y) < r || (L.tally && bound(t, d.x, d.y, 90))) n++;
    }
    return n;
  }; // rivals at a crate
  L.first?.(s, p, L, {
    rush,
    closest,
    foe,
    get free() {
      return free;
    },
  });
  // A crate is worth a squad, if one can get there with a fair chance.
  const might = s.players.map((q) => (q.alive ? Sim.strength(s, q.id) : 0));
  const top = Math.max(...might);
  const behind = might[p.id] < 0.6 * top;
  const crates = () => {
    for (const d of s.drops) {
      if (d.own === p.id) continue;
      if (d.k === 'siege') {
        // whoever gets this one probably wins, so send half of everyone, and more if that is not enough
        const there = s.troops.filter(
          (t) => !foe(t) && lengthOf(t.tx - d.x, t.ty - d.y) < Sim.ringOf(d),
        ).length;
        const need = Math.ceil(rush(d, 220) * 1.2) + 10 - there;
        if (need > 0 && free.length >= (L.tally ? need : Math.min(need, 8)) && rnd(s) < L.loot) {
          Sim.order(s, p.id, closest(d.x, d.y, Math.max(need, Math.ceil(free.length / 2))), d.x, d.y);
        }
        continue;
      }
      if (d.k === 'wagon') {
        goForWagon(s, p, L, d, { free, rush, closest, foe });
        continue;
      }
      if (rnd(s) > L.loot || s.troops.some((t) => !foe(t) && lengthOf(t.tx - d.x, t.ty - d.y) < 60)) continue;
      const need = Math.ceil(rush(d, 160) * Math.min(1.2, L.nerve)) + 5;
      const squad = [...free].sort((a, b) => lengthOf(a.x - d.x, a.y - d.y) - lengthOf(b.x - d.x, b.y - d.y));
      if (
        free.length >= need &&
        squad.length &&
        lengthOf(squad[0].x - d.x, squad[0].y - d.y) < (L.reach || 900)
      ) {
        Sim.order(s, p.id, closest(d.x, d.y, need + 2), d.x, d.y);
      }
    }
  };
  if (behind) crates(); // nothing to lose
  // Leave a guard at each base.
  for (const b of mine) if (b.k === 'base') closest(b.x, b.y, L.guard);
  // And a few at every outpost, or a third side strolls in and takes it. In a duel they are better at the front.
  const rivals = s.players.filter((q) => q.alive && !ally(s, q.id, p.id));
  if (L.keep && rivals.some((q) => !ally(s, q.id, rivals[0].id))) {
    for (const b of mine) {
      if (b.k !== 'base') {
        const at = (t: Troop) => lengthOf(t.tx - b.x, t.ty - b.y) < 90;
        let spare = s.troops.filter((t) => t.o === p.id && at(t)).length - L.keep;
        if (spare < 0) Sim.order(s, p.id, closest(b.x, b.y, -spare), b.x, b.y);
        free = free.filter((t) => !at(t) || spare-- > 0);
      }
    }
  }
  if (free.length < 4) return;
  if (!behind) crates();
  if (L.stay || free.length < 4) return;
  const k: Knowledge = {
    mine,
    others,
    foe,
    foes,
    closest,
    need: (b) => Math.ceil(foes(b.x, b.y, 170) * L.nerve * steep(b)) + 4,
    get free() {
      return free;
    },
  };
  L.act?.(s, p, L, k);
  if (L.raids && s.final === null) raidOutposts(s, p, L, k); // but not in the endgame, or wars may never end: it is time for the bases
  if (free.length < 4) return;

  if (L.lurk && free.length >= 14 && s.woods.length && rnd(s) < L.lurk) {
    // lie in wait in the trees nearest home
    const w = nearestCircle(
      s.woods.filter((w) => !s.troops.some((t) => t.o === p.id && lengthOf(t.tx - w[0], t.ty - w[1]) < 90)),
      mine,
      420,
    );
    if (w) Sim.order(s, p.id, closest(w[0], w[1], 8), w[0], w[1]);
  }
  const full = Sim.troopCount(s, p.id) >= Sim.housing(s, p.id) * 0.9;
  const power = s.players.map((q) => Sim.troopCount(s, q.id));
  const cx = free.reduce((n, t) => n + t.x, 0) / free.length;
  const cy = free.reduce((n, t) => n + t.y, 0) / free.length;
  // Everyone gangs up on a runaway leader.
  const second = [...might].sort((a, b) => b - a)[1];
  const giant =
    s.crown >= 0 && s.crown !== p.id
      ? s.crown
      : top > second * 1.3 && top !== might[p.id]
        ? might.indexOf(top)
        : -9;
  const crowded = rivals.some((q) => !ally(s, q.id, rivals[0].id)) ? Sim.housing(s, p.id) * (L.mass || 0) : 0; // in a duel waiting only helps the other
  for (let k = 0; k < L.fronts && free.length >= 4; k++) {
    let best: { b: Struct; n: number } | null = null; // what to attack, and with how many
    let score = 0;
    const going = s.troops.filter((t) => t.o === p.id && t.moving);
    for (const b of others) {
      if (b.o >= 0 && s.t < L.firstRaid * RULES.daySeconds) continue;
      if (going.some((t) => lengthOf(t.tx - b.x, t.ty - b.y) < 60)) continue;
      if (b.o < 0 && b.capBy >= 0 && b.capBy !== p.id && ally(s, b.capBy, p.id)) continue; // a teammate is already taking it
      if (b.o >= 0 && power[p.id] < crowded && s.final === null && !siege) continue;
      const def = foes(b.x, b.y, 170);
      if (
        def * L.nerve * (siege ? 0.75 : 1) + 4 > free.length &&
        !(full && L.share && free.length > 20 && power[p.id] > power[b.o])
      ) {
        continue;
      } // not worth counting walls
      const walls = s.walls.filter((w) => foe(w) && Sim.cross(cx, cy, b.x, b.y, w)).length;
      const need = Math.ceil(def * L.nerve * steep(b)) + 4 + walls * (siege ? 0.5 : 2);
      if (free.length < need && !(full && L.share && free.length > 20 && power[p.id] > power[b.o])) continue;
      // Go for the throat once clearly stronger; otherwise nibble at outposts.
      const ahead = b.o >= 0 ? power[p.id] / (power[b.o] + 8) : 1;
      const worth =
        { base: siege || ahead > 1.25 ? 5 : 1.4, barracks: 1.5, castle: 0.9 }[b.k] *
        (L.likes?.[b.o < 0 ? 'grey' : b.k] || 1) *
        (b.o >= 0 && b.o === p.grudge ? L.grudge : 1);
      const q =
        (worth * (b.o === giant ? 1.8 : 1) * (0.7 + rnd(s) * 0.6)) /
        (lengthOf(b.x - cx, b.y - cy) + 260) /
        (1 + def * 0.04 * (L.sly || 1));
      if (q > score) {
        score = q;
        best = { b, n: b.o < 0 ? need + 2 : Math.max(need * 1.3, free.length * L.share) };
      }
    }
    if (!best) break;
    setOut(s, p, L, best.b, closest(best.b.x, best.b.y, Math.ceil(best.n)));
  }
}
