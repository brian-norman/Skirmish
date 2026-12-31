// Crates and wagons: when and where they come down, and who opens them.
import { rnd } from '../chance.ts';
import { emit } from '../events.ts';
import { lengthOf } from '../exact-math.ts';
import { inAnyCircle, segDist } from '../geometry.ts';
import { deep, shoreDist, shoresOf } from '../ground/deep-water.ts';
import { riverDist } from '../ground/river.ts';
import { ally, strength } from '../players.ts';
import { NOBODY, RULES, tale } from '../rules.ts';
import type { CrateKind, Drop, Player, PlayerId, Point, State } from '../types.ts';
import { openCrate, ringOf } from './crates.ts';
import { haul } from './wagons.ts';

/** The crates that come round in turn, in every war. */
const CRATE_KINDS: CrateKind[] = ['reinforce', 'strike', 'rush', 'turncoat'];

/**
 * Drops the next crate or wagon when it is due, and sees who has each one on the ground to themselves: they open the crate, or walk the wagon home.
 * What nobody wants goes away after a while.
 */
export function runSupply(s: State, dt: number) {
  const R = RULES.supply;
  const live = s.players.filter((p) => p.alive);
  if (!R.on) return;
  if (s.t >= s.nextDrop) {
    const spot = s.drops.length < Math.max(1, Math.round(live.length / 3)) && dropSpot(s, live);
    if (spot) {
      // the four kinds come round in turn, shuffled
      if (!s.crates?.length) {
        s.crates = [...CRATE_KINDS];
        if (RULES.wagon.on && s.players.length >= RULES.wagon.from && !tale(s) && !s.coach) {
          s.crates.push('wagon');
        }
        for (let i = s.crates.length - 1; i > 0; i--) {
          const j = Math.floor(rnd(s) * (i + 1));
          [s.crates[i], s.crates[j]] = [s.crates[j], s.crates[i]];
        }
      }
      const d: Drop = {
        id: s.next++,
        k: s.crates.pop()!, // filled just above if it was empty
        x: spot[0],
        y: spot[1],
        at: s.t + R.fall,
        capBy: NOBODY,
        cap: 0,
      };
      s.drops.push(d);
      emit(s, 'drop', { x: d.x, y: d.y, kind: d.k });
      s.nextDrop = s.t + R.every * Math.max(0.6, Math.min(1.3, 4 / live.length)) * (0.8 + rnd(s) * 0.4);
    } else s.nextDrop = s.t + 2;
  }
  for (const d of s.drops) {
    if (s.t < d.at) continue;
    if (
      d.k !== 'siege' &&
      s.t > (d.left || d.at) + (d.k === 'wagon' ? RULES.wagon.life : R.life) &&
      d.capBy < 0 &&
      !(d.own! >= 0) // nor is a hoard: without an owner this compares undefined, which is false
    ) {
      d.gone = true;
      continue;
    }
    let who: PlayerId = NOBODY;
    let mixed = false;
    let still = false;
    const ring = ringOf(d);
    const T = s.troops;
    const dx = d.x;
    const dy = d.y;
    for (let i = 0; i < T.length; i++) {
      const t = T[i];
      const u = t.x - dx;
      const v = t.y - dy;
      if (!(u < ring && u > -ring && lengthOf(u, v) < ring)) continue;
      if (who < 0) who = t.o;
      else if (!ally(s, who, t.o)) {
        mixed = true;
        break;
      }
      if (t.o === d.capBy) still = true;
    }
    d.mixed = mixed;
    if (mixed) continue; // a fight stops the clock
    if (still) who = d.capBy; // teammates share a ring: whoever began opens it, and the other carries on if they go
    if (who === d.own) who = NOBODY; // somebody's hoard: they guard it, and leave it shut
    if (d.k === 'wagon') {
      haul(s, d, who, dt);
      continue;
    }
    if (who !== d.capBy) {
      if (who < 0 || !ally(s, who, d.capBy)) d.cap = 0;
      d.capBy = who;
    }
    if (
      who >= 0 &&
      (d.cap +=
        (dt / (d.k === 'siege' ? RULES.final.open : R.open)) * (s.players[who].quick ? R.quick : 1)) >= 1
    ) {
      d.gone = true;
      openCrate(s, d, who);
    }
  }
  s.drops = s.drops.filter((d) => !d.gone);
}

/** Somewhere two players can reach about equally well, leaning away from whoever is winning. */
function dropSpot(s: State, live: Player[]): Point | null {
  const power = live.map((p) => strength(s, p.id));
  const top = live[power.indexOf(Math.max(...power))].id;
  const low = live[power.indexOf(Math.min(...power))].id;
  let best: Point | null = null;
  let score = 1e9;
  for (let i = 0; i < 60; i++) {
    const x = 90 + rnd(s) * (s.w - 180);
    const y = 90 + rnd(s) * (s.h - 180);
    const luck = rnd(s) * 0.15;
    if (
      (s.river.length && riverDist(s, x, y) < RULES.river.width / 2 + 30) ||
      inAnyCircle(s.woods, x, y, 30) ||
      deep(s, x, y) ||
      (shoresOf(s).length && shoreDist(s, x, y) < 70)
    ) {
      continue;
    }
    if (s.structs.some((b) => lengthOf(b.x - x, b.y - y) < (b.k === 'base' ? RULES.gate.radius + 80 : 105))) {
      continue;
    }
    if (
      s.walls.some((w) => segDist(x, y, w.x1, w.y1, w.x2, w.y2) < 45) ||
      s.drops.some((d) => lengthOf(d.x - x, d.y - y) < 400)
    ) {
      continue;
    }
    const near = live
      .map((p): [far: number, id: PlayerId] => [
        Math.min(
          ...s.structs.filter((b) => b.o === p.id && b.k === 'base').map((b) => lengthOf(b.x - x, b.y - y)),
        ),
        p.id,
      ])
      .sort((a, b) => a[0] - b[0]);
    if (s.teams) {
      const i = near.findIndex((q) => !ally(s, q[1], near[0][1]));
      near[1] = near[i];
    } // the nearest two who are rivals
    const q =
      (near[1][0] - near[0][0]) / near[1][0] +
      luck +
      (near[0][1] === top ? 0.3 : 0) -
      (near[0][1] === low ? 0.25 : near[1][1] === low ? 0.1 : 0);
    if (q < score) {
      score = q;
      best = [Math.round(x), Math.round(y)];
    }
  }
  return best;
}
