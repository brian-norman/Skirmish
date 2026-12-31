// Going for crates and wagons.
import * as Sim from '../sim.ts';
import { ally, rnd, RULES } from '../sim.ts';
import { lengthOf } from './places.ts';
import type { Drop, Player, State, Troop } from '../sim/types.ts';
import type { Brain, CrateView, Place } from './types.ts';

// The looter sets out as soon as a crate is announced, before it looks after anything but a building under attack. Whoever is marching past turns round for it too,
// but for those on their way home, to another crate, or busy taking a building
export function rushForCrates(s: State, p: Player, L: Brain, k: CrateView) {
  if (!s.drops.length) return;
  const mine = s.structs.filter((b) => b.o === p.id);
  const taking = s.structs.filter((b) => b.capBy === p.id);
  const bound = (t: Troop, l: Place[], r: number) => l.some((b) => lengthOf(t.tx - b.x, t.ty - b.y) < r);
  let out = s.troops.filter(
    (t) =>
      t.o === p.id &&
      t.moving &&
      !bound(t, mine, 90) &&
      !bound(t, s.drops, 95) &&
      !taking.some((b) => lengthOf(t.x - b.x, t.y - b.y) < 120),
  );
  for (const d of s.drops) {
    if (d.k === 'wagon') {
      goForWagon(s, p, { ...L, loot: 1, nerve: 1.4 }, d, k);
      continue;
    }
    const siege = d.k === 'siege';
    const there = s.troops.filter(
      (t) => t.o === p.id && lengthOf(t.tx - d.x, t.ty - d.y) < Sim.ringOf(d),
    ).length;
    const n = Math.max(siege && !there ? k.free.length >> 1 : 0, Math.ceil(k.rush(d, 200) * 1.4) + 9 - there);
    const far = (t: Troop) => lengthOf(t.x - d.x, t.y - d.y);
    const men = [...k.free, ...out.filter((t) => far(t) < 700)];
    if (n <= 0 || men.length < (siege || L.tally ? n : Math.min(n, 9))) continue;
    const go = new Set(
      men
        .sort((a, b) => far(a) - far(b))
        .slice(0, n)
        .map((t) => t.id),
    );
    const left = k.free.filter((t) => !go.has(t.id));
    k.free.splice(0, k.free.length, ...left);
    out = out.filter((t) => !go.has(t.id));
    for (const q of p.plans || []) {
      q.ids = q.ids.filter((i) => !go.has(i));
      q.wing = q.wing.filter((i) => !go.has(i));
    }
    Sim.order(s, p.id, [...go], d.x, d.y);
  }
}

// A wagon: go for one nobody has, see ours home when rivals are about, and head off a rival's where it will be by the time we get there.
export function goForWagon(s: State, p: Player, L: Brain, d: Drop, { free, rush, closest, foe }: CrateView) {
  const held = d.capBy >= 0 && s.t >= d.at;
  const ours = held && ally(s, d.capBy, p.id);
  if (rnd(s) > L.loot * (ours ? 1 : held ? (L.rob ?? 1) : (L.haul ?? 1)) || !free.length) return;
  const far = (q: Place) => {
    let m = 1e9;
    for (const t of free) m = Math.min(m, lengthOf(t.x - q.x, t.y - q.y));
    return m;
  };
  let q: Place = d;
  if (held) for (let i = 0; i < 3; i++) q = Sim.whither(d, far(q) / RULES.troop.speed);
  if (far(q) > (L.reach || 900)) return;
  const there = s.troops.filter(
    (t) =>
      !foe(t) &&
      ((lengthOf(t.x - d.x, t.y - d.y) < 80 && !t.moving) ||
        (t.moving && lengthOf(t.tx - q.x, t.ty - q.y) < 110)),
  ).length;
  const need = Math.ceil(rush(d, 170) * Math.min(1.3, L.nerve)) + (ours ? 4 : 6) - there;
  if (need > (ours ? 0 : 3) && free.length >= (ours ? 1 : need)) {
    Sim.order(s, p.id, closest(q.x, q.y, need + 1), q.x, q.y);
  }
}
