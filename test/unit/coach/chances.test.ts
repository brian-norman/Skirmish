// What the coach sees in a war: where a wall would help, where there is room, and when their base would fall.
import { describe, expect, test } from 'vitest';
import * as Coach from '../../../src/coach.ts';
import {
  canTakeTheirBase,
  nearestGrey,
  raiders,
  roomFor,
  wallLineAcross,
  weakOutpost,
} from '../../../src/coach/chances.ts';
import { baseOf, FOE, ME } from '../../../src/coach/finding.ts';
import * as Sim from '../../../src/sim.ts';
import type { CoachedWar } from '../../../src/sim.ts';

/** The first war with nobody in it. */
function emptyWar(): CoachedWar {
  const s = Coach.build();
  s.troops = [];
  return s;
}
const troops = (s: CoachedWar, owner: number, count: number, x: number, y: number) =>
  Array.from({ length: count }, (_, i) =>
    Sim.addTroop(s, owner, x + (i % 10) * 4, y + Math.floor(i / 10) * 4),
  );
const send = (s: CoachedWar, owner: number, x: number, y: number) =>
  Sim.order(
    s,
    owner,
    s.troops.filter((troop) => troop.o === owner).map((troop) => troop.id),
    x,
    y,
  );

describe('a raid', () => {
  test('is rivals on their way to something of yours, while they are far off', () => {
    const s = emptyWar();
    const base = baseOf(s, ME);
    const band = troops(s, FOE, 4, base.x + 500, base.y);
    expect(raiders(s)).toEqual([]);

    send(s, FOE, base.x, base.y);
    expect(raiders(s)).toEqual(band);

    for (const troop of band) troop.x = base.x + 100;
    expect(raiders(s)).toEqual([]);
  });

  test('is stopped by a line across its way that can be built', () => {
    const s = emptyWar();
    const base = baseOf(s, ME);
    troops(s, FOE, 4, base.x + 500, base.y);
    send(s, FOE, base.x, base.y);

    const [[x1, y1], [x2, y2]] = wallLineAcross(s)!;

    expect(Math.hypot(x2 - x1, y2 - y1)).toBeCloseTo(3 * Sim.RULES.wall.length, 5);
    expect(Math.abs(x2 - x1), 'upright, as they come from the side').toBeLessThan(5);
    expect((x1 + x2) / 2).toBeGreaterThan(base.x + Sim.RULES.gate.radius);
    expect((x1 + x2) / 2).toBeLessThan(base.x + 500);
  });

  test('without one there is nothing to stop', () => {
    expect(wallLineAcross(emptyWar())).toBeNull();
  });
});

describe('room for a building', () => {
  test.each(['barracks', 'castle'] as const)('is where a %s may stand', (piece) => {
    const s = emptyWar();

    const [x, y] = roomFor(s, piece)!;

    expect(Sim.blockedAt(s, ME, piece, x, y)).toBe('');
  });

  test('is nearer to the rival for a castle than for a barracks', () => {
    const s = emptyWar();
    const rival = baseOf(s, FOE);
    const away = (piece: 'barracks' | 'castle') => {
      const [x, y] = roomFor(s, piece)!;
      return Math.hypot(x - rival.x, y - rival.y);
    };

    expect(away('castle')).toBeLessThan(away('barracks'));
  });
});

describe('whether everyone together could take their base', () => {
  // Ten rivals. `least`: with how many it is time
  test.each([
    { when: 'on an ordinary day', least: 44, more: {} },
    { when: 'in the endgame', least: 30, more: { final: 100 } },
    { when: 'with siege power', least: 18, more: { siege: 1000 } },
    { when: 'against a last stand', least: 53, more: { stand: true } },
    { when: 'against a castle', least: 53, more: { castle: true } },
  ])('$when it takes $least against ten', ({ least, more }) => {
    const {
      final = null,
      siege = 0,
      stand = false,
      castle = false,
    } = more as Partial<Record<'final' | 'siege', number> & Record<'stand' | 'castle', boolean>>;
    const s = emptyWar();
    const base = baseOf(s, FOE);
    s.final = final;
    s.players[ME].siege = siege;
    s.players[FOE].stand = stand;
    if (castle) Sim.addStruct(s, 'castle', FOE, base.x, base.y + 60);
    troops(s, FOE, 10, base.x, base.y);
    troops(s, ME, least - 1, 300, 600);

    expect(canTakeTheirBase(s)).toBe(false);
    troops(s, ME, 1, 300, 650);
    expect(canTakeTheirBase(s)).toBe(true);
  });
});

test('an outpost is weak with few guards for those who stand still', () => {
  const s = emptyWar();
  const post = Sim.addStruct(s, 'barracks', FOE, 700, 200);
  troops(s, FOE, 3, post.x, post.y);
  troops(s, ME, 13, 300, 600);
  expect(weakOutpost(s)).toBeNull();

  troops(s, ME, 1, 300, 650);
  expect(weakOutpost(s)).toBe(post);

  post.capBy = ME;
  expect(weakOutpost(s), 'somebody is on it').toBeNull();
});

test('the grey building to go for is the nearest that nobody is taking', () => {
  const s = emptyWar();
  const first = nearestGrey(s)!;
  expect([first.x, first.y]).toEqual(s.coach.post);

  first.capBy = FOE;

  expect(nearestGrey(s)).not.toBe(first);
});
