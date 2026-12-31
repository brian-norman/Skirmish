// Plans built on what one puts on the map: castles and walls.
import type { Strategy } from '../types.ts';

export const castler: Strategy = {
  id: 'castler',
  words: 'Pushes castles forward, on hills if it can, and fights beside them',
  uses: ['castle', 'hill'],
  shows: 'castles',
  mind: { guard: 4, want: { castle: 1.6 } },
  keeps: ['castle'],
  plan(k) {
    const goal = k.weakest();
    if (!goal || !k.me.inv.castle) return;
    const front =
      k
        .mine()
        .filter((struct) => !k.mine('castle').some((castle) => k.dist(struct, castle) < k.rules.castle.aura))
        .sort((a, b) => k.dist(a, goal) - k.dist(b, goal))[0] || k.home(goal);
    const distance = k.dist(front, goal) || 1;
    const furthest = front.k === 'base' ? 190 : 100;
    const share = Math.min(furthest, Math.max(60, distance - 200)) / distance;
    const spot = { x: front.x + (goal.x - front.x) * share, y: front.y + (goal.y - front.y) * share };
    const hilltop = k.s.hills
      .map(([x, y]) => ({ x, y }))
      .filter((top) => k.dist(top, front) < 230)
      .sort((a, b) => k.dist(a, spot) - k.dist(b, spot))[0];
    if (hilltop && k.build('castle', hilltop, 60)) return;
    k.build('castle', spot, 130);
  },
};

export const warden: Strategy = {
  id: 'warden',
  words: 'Rings its outposts with walls, so that nearly everyone can go and fight',
  uses: ['wall'],
  shows: 'walls',
  mind: { guard: 2, share: 0.9, nerve: 1.3, want: { wall: 3 } },
  keeps: ['wall'],
  plan(k) {
    const open = [...k.mine('barracks'), ...k.mine('castle')]
      .filter((struct) => k.ringed(struct) < 7)
      .sort((a, b) => k.threat(a) - k.threat(b))[0];
    if (open && k.me.inv.wall >= 6) k.ring(open, 58);
    else if (k.me.inv.wall >= 24) k.ring(k.mine('base')[0], k.rules.gate.radius + 30);
  },
};
