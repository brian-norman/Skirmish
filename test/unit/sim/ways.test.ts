// The quickest way round lakes and over bridges, and the turns that troops are given for it.
import { describe, expect, test } from 'vitest';
import { dryWay } from '../../../src/sim/ground/deep-water.ts';
import { quickest, setRoute } from '../../../src/sim/ground/ways.ts';
import { RULES } from '../../../src/sim/rules.ts';
import { addTroop } from '../../../src/sim/things.ts';
import type { State } from '../../../src/sim/types.ts';
import { BRIDGE, emptyWar, withLake, withRiver } from './small-war.ts';

/** What wading the river once costs more than dry land. */
const WADING = RULES.river.width * (1 / RULES.troop.wade - 1);

/** A troop at (300, 400) that is going to (700, 400), straight over the middle of the map. */
function walker(war: State) {
  const troop = addTroop(war, 0, 300, 400);
  troop.tx = 700;
  troop.ty = 400;
  return troop;
}

describe('the quickest way', () => {
  test('over open ground is straight', () => {
    expect(quickest(emptyWar(), 300, 400, 700, 400)).toEqual({ cost: 400, a: -1, b: -1 });
  });

  test('goes round a lake', () => {
    const way = quickest(withLake(emptyWar()), 300, 400, 700, 400);

    expect(way.a).toBeGreaterThanOrEqual(0);
    expect(way.b).toBeGreaterThanOrEqual(0);
    // By the corners themselves it would be 483.
    expect(way.cost).toBeGreaterThan(400 + 80);
    expect(way.cost).toBeLessThan(560);
  });

  test('is as long there as back', () => {
    const war = withLake(emptyWar());

    expect(quickest(war, 700, 420, 300, 380).cost).toBeCloseTo(quickest(war, 300, 380, 700, 420).cost, 9);
  });

  test('counts wading a river', () => {
    expect(quickest(withRiver(emptyWar()), 300, 400, 700, 400).cost).toBeCloseTo(400 + WADING, 9);
  });

  test('counts it anew when the river is easier to wade', () => {
    const war = withRiver(emptyWar());
    quickest(war, 300, 400, 700, 400);

    war.wade = 0.5;

    expect(quickest(war, 300, 400, 700, 400).cost).toBeCloseTo(400 + RULES.river.width, 9);
  });

  test('takes a bridge that is near, from one end to the other', () => {
    const way = quickest(withRiver(emptyWar(), BRIDGE), 300, 400, 700, 400);

    expect(way.cost).toBeCloseTo(400, 9);
    expect(way.a).not.toBe(way.b);
  });

  test('wades when the bridge is far', () => {
    const way = quickest(withRiver(emptyWar(), BRIDGE), 460, 10, 540, 10);

    expect(way).toEqual({ cost: 80 + WADING, a: -1, b: -1 });
  });

  test('is none when the sea lies between', () => {
    const war = emptyWar();
    war.lakes = [
      [
        [400, -50],
        [600, -50],
        [600, 850],
        [400, 850],
      ],
    ];

    expect(quickest(war, 300, 400, 700, 400).cost).toBeGreaterThanOrEqual(1e9);
  });
});

describe('the turns of a troop', () => {
  test('there are none when nothing is in the way', () => {
    const war = emptyWar();
    const troop = walker(war);

    setRoute(war, troop);

    expect(troop.wp).toBeNull();
  });

  test('stay as they are when the straight way is dry', () => {
    const war = withLake(emptyWar());
    const troop = walker(war);
    troop.ty = 100;
    troop.tx = 100;
    troop.wp = [[200, 200]];

    setRoute(war, troop);

    expect(troop.wp).toEqual([[200, 200]]);
  });

  test('lead round a lake with dry feet', () => {
    const war = withLake(emptyWar());
    const troop = walker(war);

    setRoute(war, troop);

    const stops = [[troop.x, troop.y], ...troop.wp!, [troop.tx, troop.ty]];
    expect(stops.length).toBeGreaterThan(2);
    for (let i = 1; i < stops.length; i++) {
      expect(dryWay(war, stops[i - 1][0], stops[i - 1][1], stops[i][0], stops[i][1])).toBe(true);
    }
  });

  test('lead over a bridge in three lanes', () => {
    const war = withRiver(emptyWar(), BRIDGE);
    const crowd = [1, 2, 3].map(() => walker(war));

    for (const troop of crowd) setRoute(war, troop);

    const lanes = crowd.map((troop) => troop.wp!.map(([, y]) => y));
    expect(lanes.map(([first]) => first).toSorted((a, b) => a - b)).toEqual([387, 400, 413]);
    for (const [first, last] of lanes) expect(last).toBe(first);
    expect(crowd[0].wp!.map(([x]) => x)).toEqual([454, 546]);
  });
});
