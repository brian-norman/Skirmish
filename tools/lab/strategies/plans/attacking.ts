// Plans that go for what rivals have.
import type { Strategy } from '../types.ts';

export const rusher: Strategy = {
  id: 'rusher',
  words: 'Everyone at the nearest rival base, from the first day',
  uses: ['base', 'barracks'],
  shows: '-first',
  mind: { stay: true, guard: 0, want: { barracks: 1, strike: 1 } },
  keeps: ['barracks'],
  plan(k) {
    const goal = k.bases().sort((a, b) => k.walk(a) - k.walk(b))[0];
    if (!goal) return;
    const home = k.mine('base')[0];
    // Barracks go up close to the victim, and new troops with them.
    if (k.me.inv.barracks) {
      const share = Math.max(0.3, 1 - 330 / k.dist(home, goal));
      const spot = { x: home.x + (goal.x - home.x) * share, y: home.y + (goal.y - home.y) * share };
      k.build('barracks', spot, 220);
    }
    const hands = k.hands(0);
    if (hands.length >= Math.max(k.s.t < 60 ? 14 : 10, k.need(goal, 1.05))) {
      k.send(hands, goal, 999);
      return;
    }
    for (const grey of k.greys()) {
      if (!k.going(grey) && k.far(grey) < 450) k.send(hands, grey, k.need(grey, 1.2), true);
    }
  },
};

export const raider: Strategy = {
  id: 'raider',
  words: 'Small squads at badly guarded outposts, several at once',
  uses: ['barracks'],
  shows: 'outposts',
  mind: { stay: true, guard: 4, want: { barracks: 0.5 } },
  plan(k) {
    const hands = k.hands(5);
    const targets = k
      .outposts()
      .sort((a, b) => k.far(a) * (1 + k.guards(a) / 6) - k.far(b) * (1 + k.guards(b) / 6))
      .slice(0, 4);
    for (const target of targets) if (!k.going(target)) k.send(hands, target, k.need(target, 1.2), true);
    const prey = k.weakest();
    if (prey && hands.length >= k.need(prey, 1.5) + 10) k.send(hands, prey, 999);
  },
};

export const vulture: Strategy = {
  id: 'vulture',
  words: "Waits until a rival's army is away or hurt, then takes their base",
  uses: ['base'],
  shows: '-outposts',
  mind: { stay: true, guard: 4, want: { barracks: 1 } },
  plan(k) {
    const hands = k.hands(4);
    for (const grey of k.greys()) if (!k.going(grey)) k.send(hands, grey, k.need(grey, 1.2), true);
    const open = k
      .bases()
      .filter((base) => hands.length >= k.need(base, 1.3) + 4)
      .sort((a, b) => k.guards(a) * 40 + k.far(a) - k.guards(b) * 40 - k.far(b))[0];
    if (open) k.send(hands, open, 999);
    else if (k.full()) {
      const outpost = k.outposts(false).sort((a, b) => k.need(a, 1) - k.need(b, 1))[0];
      if (outpost && hands.length >= k.need(outpost, 1.2)) k.send(hands, outpost, k.need(outpost, 1.5));
    }
  },
};

export const kingslayer: Strategy = {
  id: 'kingslayer',
  words: 'Grows quietly and hits whoever wears the crown, for the reward',
  uses: ['crown'],
  shows: 'crowned',
  mind: { firstRaid: 1.5, nerve: 1.7, guard: 5, want: { barracks: 1 } },
  plan(k) {
    const king = k.s.crown;
    if (king < 0 || !k.foe(king)) return;
    const hands = k.hands(3);
    const target = k.s.structs
      .filter((struct) => struct.o === king)
      .sort((a, b) => k.far(a) * (1 + k.guards(a) / 8) - k.far(b) * (1 + k.guards(b) / 8))
      .find((struct) => hands.length >= k.need(struct, 0.9));
    if (target) k.send(hands, target, k.need(target, 1.4));
  },
};

export const ambusher: Strategy = {
  id: 'ambusher',
  words: 'Hides the army in a forest near the front and strikes from there',
  uses: ['wood', 'charge', 'flank'],
  shows: 'woods',
  mind: { guard: 4, lurk: 0.3 },
  // From forest to forest: those near a building we want hold the squad until it is big enough, and it sets out from under the trees.
  plan(k) {
    const hands = k.hands(3);
    const woods = k.s.woods.map(([x, y, radius]) => ({ x, y, radius }));
    const goals = [...k.bases(), ...k.outposts()];

    for (const wood of woods) {
      const squad = hands.filter((troop) => k.dist(troop, wood) < wood.radius + 40);
      if (squad.length < 5) continue;
      const passing = k.crowd(wood, wood.radius + 120);
      if (passing && squad.length >= k.rivals(passing, 70)) {
        k.send(squad, passing, 999);
        return;
      }
      const target = goals
        .filter((goal) => k.dist(goal, wood) < 420 && squad.length >= k.need(goal, 1.1))
        .sort((a, b) => k.dist(a, wood) - k.dist(b, wood))[0];
      if (target) {
        k.send(squad, target, 999);
        return;
      }
    }

    let best = null;
    let least = 1e9;
    for (const wood of woods) {
      for (const goal of goals) {
        const effort = k.dist(wood, goal) + k.far(wood) * 0.6;
        if (k.dist(wood, goal) < 330 && k.far(wood) < 800 && effort < least) {
          least = effort;
          best = wood;
        }
      }
    }
    if (!best) return;
    const { x, y, radius } = best;
    const outside = hands.filter((troop) => k.dist(troop, { x, y }) > radius + 40);
    k.send(outside, best, 999, false, 7);
  },
};
