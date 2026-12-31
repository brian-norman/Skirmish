// Plans built on what comes from outside: crates, wagons and airstrikes.
import type { Strategy } from '../types.ts';
import type { Drop } from '../../../../src/sim/types.ts';

export const bomber: Strategy = {
  id: 'bomber',
  words: 'Saves airstrikes for the defenders of a building, and walks in behind them',
  uses: ['strike'],
  shows: 'strikes',
  mind: { guard: 5, loot: 1, nerve: 1.6, want: { strike: 4 } },
  keeps: ['strike'],
  plan(k) {
    if (!k.me.inv.strike) return;
    const hands = k.hands(4);
    let target = null;
    let best = 0;
    for (const struct of [...k.bases(), ...k.outposts(false)]) {
      const guards = k.guards(struct);
      const score = guards * (struct.k === 'base' ? 1.5 : 1) - k.far(struct) / 200;
      if (guards >= 7 && hands.length >= guards * 0.8 + 4 && score > best) {
        best = score;
        target = struct;
      }
    }
    const crowd = target && k.crowd(target, 170);
    if (!target || !crowd) return;
    k.drop(crowd);
    k.send(hands, target, 999);
  },
};

export const scavenger: Strategy = {
  id: 'scavenger',
  words: 'First at every crate, and in force',
  uses: ['supply'],
  shows: 'crates',
  mind: { nerve: 1.8, guard: 4, loot: 1, want: { strike: 1 } },
  plan(k) {
    const hands = k.hands(3);
    for (const crate of k.s.drops) {
      if (crate.k === 'siege' || k.going(crate, 60, 6)) continue;
      k.send(hands, crate, Math.ceil(k.rivals(crate, 160) * 1.3) + 7, true);
    }
  },
};

export const carter: Strategy = {
  id: 'carter',
  words: 'Goes for every wagon in force, and sees it home',
  uses: ['wagon'],
  from: 4,
  shows: 'wagons',
  mind: { nerve: 1.6, guard: 4, loot: 0.8 },
  plan(k) {
    const hands = k.hands(3);
    for (const wagon of k.wagons()) {
      const isOurs = wagon.capBy >= 0 && !k.foe(wagon.capBy);
      const spot = k.meet(wagon);
      const count = Math.ceil(k.rivals(wagon, 200) * 1.3) + 8 - k.friends(wagon, 80);
      if (count > 0 && !k.going(spot, 110, count)) k.send(hands, spot, count, !isOurs);
    }
  },
};

export const highwayman: Strategy = {
  id: 'highwayman',
  words: 'Lets others load the wagon, walls off the road ahead of it, and robs them there',
  uses: ['wagon', 'wall'],
  from: 4,
  shows: 'robbed',
  mind: { nerve: 1.5, guard: 4, loot: 0.4 },
  keeps: ['wall'],
  plan(k, memory) {
    const hands = k.hands(3);

    /** Four pieces of wall across the road, where the wagon will be in six seconds. */
    const blockRoad = (wagon: Drop) => {
      const ahead = k.Sim.whither(wagon, 6);
      const distance = k.dist(ahead, wagon);
      if (distance <= 60) return;
      memory.blocked = wagon.id;
      const ux = (ahead.x - wagon.x) / distance;
      const uy = (ahead.y - wagon.y) / distance;
      for (let i = -2; i < 2; i++) {
        k.Sim.placeWall(k.s, k.me.id, {
          x1: ahead.x - uy * i * 40,
          y1: ahead.y + ux * i * 40,
          x2: ahead.x - uy * (i + 1) * 40,
          y2: ahead.y + ux * (i + 1) * 40,
        });
      }
    };

    /** Lies in wait beside the road that a wagon nobody has will most likely take. */
    const lieInWait = (wagon: Drop) => {
      const goal = k.bases().sort((a, b) => k.dist(a, wagon) - k.dist(b, wagon))[0];
      if (!goal) return;
      const share = Math.min(0.4, 150 / k.dist(goal, wagon));
      const lair = { x: wagon.x + (goal.x - wagon.x) * share, y: wagon.y + (goal.y - wagon.y) * share };
      if (!k.going(lair, 60, 8) && k.friends(lair, 70) < 8) k.send(hands, lair, 10);
    };

    for (const wagon of k.wagons()) {
      const isTheirs = wagon.capBy >= 0 && k.foe(wagon.capBy);
      const canBlock = k.me.inv.wall >= 4 && memory.blocked !== wagon.id;
      if (isTheirs && canBlock && k.far(wagon) < 700 && hands.length > 9) blockRoad(wagon);
      const count = Math.ceil(k.rivals(wagon, 130) * 1.25) + (isTheirs ? 4 : 7) - k.friends(wagon, 80);
      if (count <= 0) continue;
      if (isTheirs) {
        const spot = k.meet(wagon);
        if (!k.going(spot, 110, count)) k.send(hands, spot, count, true);
      } else if (wagon.capBy >= 0) k.send(hands, k.meet(wagon), count);
      else lieInWait(wagon);
    }
  },
};
