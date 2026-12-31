// Planning a line of walls: what it joins, how it follows the pointer, and that every piece is one that the rules would build.
import { describe, expect, test } from 'vitest';
import { distance } from '../../../src/main/places.ts';
import type { Joint } from '../../../src/main/types.ts';
import type { Drafter } from '../../../src/main/wall-plan.ts';
import {
  drawLine,
  findJoint,
  findLooseEnds,
  fitBetweenWalls,
  isLooseEnd,
  planLoosePiece,
  planWalls,
  traceLine,
} from '../../../src/main/wall-plan.ts';
import * as Sim from '../../../src/sim.ts';
import type { PlannedWall } from '../../../src/render/types.ts';
import type { Point, Segment, State } from '../../../src/sim/types.ts';
import { emptyWar, teamWar, withLake } from '../sim/small-war.ts';

const PIECE = Sim.RULES.wall.length;
const WE = 0;
const RIVAL = 1;

/** An empty map with these walls on it, all of them ours unless told, and plenty of walls to build. */
function warWith(walls: [x1: number, y1: number, x2: number, y2: number][], owner = WE): State {
  const war = emptyWar();
  for (const ends of walls) Sim.addWall(war, owner, ...ends);
  war.players[WE].inv.wall = 30;
  return war;
}

const withMouse = (state: State, zoom = 1): Drafter => ({ state, seat: WE, zoom, touch: false });
const withFinger = (state: State, zoom = 1): Drafter => ({ state, seat: WE, zoom, touch: true });

/** Without the wall that is noted there. */
const placeOf = (joint: Joint | null) => joint && [joint[0], joint[1]];

const lengthOf = (piece: Segment) => distance([piece.x1, piece.y1], [piece.x2, piece.y2]);
const reasons = (plan: PlannedWall[]) => plan.map((piece) => piece.why);

/** A wall from (400, 400) to (440, 400). */
const WALL: [number, number, number, number] = [400, 400, 440, 400];

describe('loose ends', () => {
  test('a wall by itself has two', () => {
    expect(findLooseEnds(warWith([WALL]), WE)).toEqual([
      [400, 400],
      [440, 400],
    ]);
  });

  test('where two walls meet there is none', () => {
    const war = warWith([WALL, [440, 400, 480, 400]]);
    expect(findLooseEnds(war, WE)).toEqual([
      [400, 400],
      [480, 400],
    ]);
  });

  test.each([
    { gap: 11, isLoose: false },
    { gap: 12, isLoose: true },
  ])('an end $gap from another wall is loose: $isLoose', ({ gap, isLoose }) => {
    const war = warWith([WALL, [440 + gap, 400, 480 + gap, 400]]);
    expect(isLooseEnd(war.walls, war.walls[0], [440, 400])).toBe(isLoose);
  });

  test("a rival's walls have none for us, a teammate's do", () => {
    const rivals = warWith([WALL], RIVAL);
    const team = teamWar(0, 0);
    Sim.addWall(team, RIVAL, ...WALL);

    expect(findLooseEnds(rivals, WE)).toEqual([]);
    expect(findLooseEnds(team, WE)).toHaveLength(2);
  });
});

describe('joining a wall', () => {
  // On the screen it is always as far, but never less than 28 on the map, nor more than 48.
  test.each([
    { hand: 'a mouse', drafterOf: withMouse, zoom: 1, reach: 28 },
    { hand: 'a finger', drafterOf: withFinger, zoom: 1, reach: 30 },
    { hand: 'a mouse', drafterOf: withMouse, zoom: 0.5, reach: 40 },
    { hand: 'a mouse', drafterOf: withMouse, zoom: 0.2, reach: 48 },
    { hand: 'a finger', drafterOf: withFinger, zoom: 2.5, reach: 28 },
  ])('$hand at zoom $zoom reaches $reach', ({ drafterOf, zoom, reach }) => {
    const drafter = drafterOf(warWith([WALL]), zoom);

    expect(placeOf(findJoint(drafter, [400 - reach + 0.5, 400]))).toEqual([400, 400]);
    expect(findJoint(drafter, [400 - reach - 0.5, 400])).toBeNull();
  });

  test('says which wall it is', () => {
    const war = warWith([WALL]);
    expect(findJoint(withMouse(war), [395, 400])?.w).toBe(war.walls[0]);
  });

  test('halfway along a wall, the nearest place counts, but from half as far', () => {
    const drafter = withMouse(warWith([[400, 400, 480, 400]]));

    expect(placeOf(findJoint(drafter, [441, 413]))).toEqual([441, 400]);
    expect(findJoint(drafter, [441, 415])).toBeNull();
  });

  test('an end that is taken does not reach as far as a loose one', () => {
    const drafter = withMouse(warWith([WALL, [440, 400, 480, 400]]));

    expect(placeOf(findJoint(drafter, [400, 420]))).toEqual([400, 400]);
    expect(findJoint(drafter, [440, 420])).toBeNull();
  });

  test("a rival's wall is not joined", () => {
    expect(findJoint(withMouse(warWith([WALL], RIVAL)), [399, 400])).toBeNull();
  });

  test('a short line does not go straight back to the wall it set out from', () => {
    const drafter = withMouse(warWith([WALL]));
    const line: Point[] = [
      [440, 400],
      [440, 440],
    ];
    expect(findJoint(drafter, [440, 405])).not.toBeNull();
    expect(findJoint(drafter, [440, 405], line)).toBeNull();
  });

  test('a line of three pieces can close on its own beginning, a shorter one cannot', () => {
    const drafter = withMouse(emptyWar());
    const line: Point[] = [
      [500, 500],
      [540, 500],
      [540, 540],
      [500, 540],
    ];
    const joint = findJoint(drafter, [505, 510], line);

    expect(placeOf(joint)).toEqual([500, 500]);
    expect(joint?.w).toBeUndefined();
    expect(findJoint(drafter, [505, 510], line.slice(0, 3))).toBeNull();
  });
});

describe('planning pieces', () => {
  const nodes: Point[] = [
    [500, 500],
    [540, 500],
    [580, 500],
  ];

  test('there is one between every two places', () => {
    expect(planWalls(withMouse(warWith([])), nodes, null, null)).toEqual([
      { x1: 500, y1: 500, x2: 540, y2: 500, why: '' },
      { x1: 540, y1: 500, x2: 580, y2: 500, why: '' },
    ]);
  });

  test('those after the last wall we have say so', () => {
    const war = warWith([]);
    war.players[WE].inv.wall = 1;
    expect(reasons(planWalls(withMouse(war), nodes, null, null))).toEqual(['', 'Out of walls']);
  });

  test('one that is refused takes no wall', () => {
    const war = withLake(warWith([])); // from (400, 300) to (600, 500)
    war.players[WE].inv.wall = 1;
    const ashore: Point[] = [
      [560, 400],
      [600, 400],
      [640, 400],
      [680, 400],
    ];
    expect(reasons(planWalls(withMouse(war), ashore, null, null))).toEqual(['Water', '', 'Out of walls']);
  });

  test('a piece that would cross one before it is refused', () => {
    const loop: Point[] = [
      [500, 500],
      [540, 500],
      [540, 530],
      [520, 480],
    ];
    expect(reasons(planWalls(withMouse(warWith([])), loop, null, null))).toEqual(['', '', 'A wall is here']);
  });

  test('a piece that joins a wall halfway along stops just short of it, and one that joins nothing is refused', () => {
    const war = warWith([[400, 400, 480, 400]]);
    const down: Point[] = [
      [440, 400],
      [440, 440],
    ];
    const joint = findJoint(withMouse(war), down[0]);

    const [joined] = planWalls(withMouse(war), down, joint, null);
    const [apart] = planWalls(withMouse(war), down, null, null);

    expect(joined.why).toBe('');
    expect(joined.y1).toBeGreaterThan(400);
    expect(joined.y1).toBeLessThanOrEqual(412);
    expect(joined).toMatchObject({ x1: 440, x2: 440, y2: 440 });
    expect(apart).toMatchObject({ y1: 400, why: 'A wall is here' });
  });
});

describe('a piece that has to be shorter', () => {
  const war = warWith([[400, 400, 480, 400]]);
  const piece = { x1: 440, y1: 400, x2: 440, y2: 440 };

  test('gives way only at an end that joins something', () => {
    const atStart = fitBetweenWalls({ state: war, seat: WE }, piece, [], true, false);
    const atEnd = fitBetweenWalls({ state: war, seat: WE }, piece, [], false, true);

    expect(atStart).toMatchObject({ y2: 440 });
    expect(atEnd).toBeNull();
  });

  test('is not worth building when less than 10 is left', () => {
    const tiny = { x1: 440, y1: 400, x2: 440, y2: 412 };
    expect(fitBetweenWalls({ state: war, seat: WE }, tiny, [], true, false)).toBeNull();
  });
});

describe('following the pointer', () => {
  const start: Point = [500, 600];

  test.each([
    { way: 15, settled: 1, shown: 0 },
    { way: 25, settled: 1, shown: 1 },
    { way: 45, settled: 2, shown: 1 },
    { way: 65, settled: 2, shown: 2 },
  ])('$way away it shows $shown pieces and $settled places are settled', ({ way, settled, shown }) => {
    const line = traceLine(withMouse(warWith([])), [start], null, [500 + way, 600]);

    expect(line.nodes).toHaveLength(settled);
    expect(line.plan).toHaveLength(shown);
  });

  test('every piece is as long as the rules have it, whichever way it goes', () => {
    const { plan } = traceLine(withMouse(warWith([])), [start], null, [713, 487]);

    expect(plan.length).toBeGreaterThan(4);
    for (const piece of plan) expect(lengthOf(piece)).toBeCloseTo(PIECE, 0);
  });

  test('pulling back takes pieces away again', () => {
    const drafter = withMouse(warWith([]));
    const there = traceLine(drafter, [start], null, [700, 600]);
    let back = there;
    for (let x = 690; x >= 510; x -= 10) back = traceLine(drafter, back.nodes, null, [x, 600]);

    expect(there.plan).toHaveLength(5);
    expect(back).toEqual({ nodes: [start], plan: [], end: null });
  });

  test('one move adds 40 pieces at most', () => {
    const war = Object.assign(warWith([]), { w: 9000 });
    expect(traceLine(withMouse(war), [start], null, [8000, 600]).nodes).toHaveLength(41);
  });

  test('a line fits between two walls, in pieces that are allowed and at most a little longer', () => {
    const war = warWith([WALL, [600, 400, 640, 400]]);
    const drafter = withMouse(war);
    const from = findJoint(drafter, [440, 400])!;

    const { plan, end } = traceLine(drafter, [from], from, [592, 405]);

    expect(placeOf(end)).toEqual([600, 400]);
    expect(reasons(plan)).toEqual(['', '', '', '']);
    expect(plan[0]).toMatchObject({ x1: 440, y1: 400 });
    expect(plan.at(-1)).toMatchObject({ x2: 600, y2: 400 });
    for (const piece of plan) expect(lengthOf(piece)).toBeLessThanOrEqual(PIECE * 1.08);
  });

  test('a joint that cannot be reached is left alone, and the line goes on to the pointer', () => {
    const war = withLake(warWith([[610, 400, 650, 400]]));
    const line = traceLine(withMouse(war), [[380, 400]], null, [606, 402]);

    expect(line.end).toBeNull();
    expect(reasons(line.plan)).toContain('Water');
  });
});

describe('a line that begins at a wall', () => {
  const war = warWith([
    [400, 400, 440, 400],
    [440, 400, 480, 400],
    [480, 400, 520, 400],
  ]);
  const raw: Point = [420, 413];
  const start = findJoint(withFinger(war), raw)!;
  const line = { nodes: [start], raw, start };

  test('joins it when it goes away from it', () => {
    const drawn = drawLine(withFinger(war), line, [420, 480]);

    expect(drawn.start).toBe(start);
    expect(drawn.joins).toEqual([start]);
    expect(reasons(drawn.plan).every((why) => !why)).toBe(true);
  });

  test('is one of its own when it goes along it, but can still turn away at first', () => {
    const drawn = drawLine(withFinger(war), line, [450, 416]);

    expect(drawn.plan[0]).toMatchObject({ x1: 420, y1: 413, why: '' });
    expect(drawn.joins).not.toContain(start);
    expect(drawn.start).toBe(start);
  });

  test('is one of its own for good once it is longer', () => {
    const drawn = drawLine(withFinger(war), line, [510, 416]);

    expect(drawn.nodes[0]).toEqual(raw);
    expect(drawn.start).toBeNull();
  });
});

describe('a wall in hand under the mouse', () => {
  test('is a loose piece with nothing near', () => {
    expect(planLoosePiece([500, 600], null)).toEqual({ x1: 480, y1: 600, x2: 520, y2: 600 });
  });

  test.each([
    { name: 'its first end', at: [395, 402], to: { x1: 400, y1: 400, x2: 360, y2: 400 } },
    { name: 'its second end', at: [484, 402], to: { x1: 480, y1: 400, x2: 520, y2: 400 } },
    { name: 'halfway, below', at: [440, 409], to: { x1: 440, y1: 400, x2: 440, y2: 440 } },
    { name: 'halfway, above', at: [440, 391], to: { x1: 440, y1: 400, x2: 440, y2: 360 } },
  ] satisfies { name: string; at: Point; to: Segment }[])('carries on from a wall at $name', ({ at, to }) => {
    const war = warWith([[400, 400, 480, 400]]);
    const piece = planLoosePiece(at, findJoint(withMouse(war), at));
    for (const side of ['x1', 'y1', 'x2', 'y2'] as const) expect(piece[side]).toBeCloseTo(to[side]);
  });
});
