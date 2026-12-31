// The fingerprint by which players notice that they have drifted apart, and wars saved by older versions.
import { describe, expect, test } from 'vitest';
import { deep } from '../../../src/sim/ground/deep-water.ts';
import { fit, mark } from '../../../src/sim/saving.ts';
import { addStruct, addTroop, addWall } from '../../../src/sim/things.ts';
import type { SavedState, State } from '../../../src/sim/types.ts';
import { BRIDGE, emptyWar, LAKE, withLake, withRiver } from './small-war.ts';

/** A war with one of everything in it. */
function fullWar() {
  const war = withRiver(withLake(emptyWar()), BRIDGE);
  war.woods = [[200, 600, 40]];
  war.hills = [[800, 200, 90]];
  war.coast = [
    [5, 5],
    [995, 5],
    [995, 795],
  ];
  addStruct(war, 'base', 0, 200, 200);
  addTroop(war, 0, 250, 250);
  addWall(war, 0, 300, 100, 340, 100);
  war.drops.push({ id: war.next++, k: 'rush', x: 700, y: 600, at: 5, capBy: -1, cap: 0 });
  war.morrow = ['castle', 'wall'];
  // Fresh lists, as the tests change them in place.
  return structuredClone(war);
}

type Change = [what: string, change: (war: State) => unknown];

describe('the fingerprint', () => {
  test('is the same for a copy, and changes nothing', () => {
    const war = fullWar();
    const before = JSON.stringify(war);

    expect(mark(war)).toBe(mark(JSON.parse(before)));
    expect(JSON.stringify(war)).toBe(before);
  });

  test.each<Change>([
    ['chance', (war) => war.rng++],
    ['the number of steps', (war) => war.n++],
    ['where a troop stands', (war) => (war.troops[0].x += 0.01)],
    ['where a troop stands, up or down', (war) => (war.troops[0].y += 0.01)],
    ['whose troop it is', (war) => (war.troops[0].o = 1)],
    ['one more troop', (war) => addTroop(war, 0, 260, 250)],
    ['how much a wall can take', (war) => war.walls[0].hp--],
    ['whose building it is', (war) => (war.structs[0].o = 1)],
    ['how far a takeover is', (war) => (war.structs[0].cap = 0.5)],
    ['where a crate is', (war) => (war.drops[0].x += 1)],
    ['how far it is opened', (war) => (war.drops[0].cap = 0.5)],
    ['a forest', (war) => (war.woods[0][2] += 1)],
    ['a hill', (war) => (war.hills[0][0] += 1)],
    ['a bridge', (war) => (war.bridges[0][1] += 1)],
    ['the coast', (war) => (war.coast[1][1] += 1)],
    ['a lake', (war) => (war.lakes[0][2][0] += 1)],
    ['who wears the crown', (war) => (war.crown = 0)],
    ["tomorrow's choice", (war) => (war.morrow = ['castle', 'barracks'])],
    ['a side', (war) => (war.players[1].team = 0)],
    ['a last stand', (war) => (war.players[1].stand = true)],
    ['broken walls', (war) => (war.players[1].rubble = [[1, 2, 3, 4]])],
    ['siege power', (war) => (war.players[1].siege = 50)],
    ['the help for whoever is behind', (war) => (war.players[1].spur = 1.1)],
    ['a temper', (war) => (war.players[1].temper = 'bold')],
    ['a grudge', (war) => (war.players[1].grudge = 0)],
    ['a plan', (war) => (war.players[1].plans = [{ to: 1, ids: [], wing: [], at: null, by: 0 }])],
    ['the endgame', (war) => (war.final = 10)],
    ['the next siege crate', (war) => (war.siegeAt = 10)],
  ])('changes with %s', (_, change) => {
    const war = fullWar();
    const before = mark(war);

    change(war);

    expect(mark(war)).not.toBe(before);
  });

  // These decide how the war goes on, but the fingerprint only changes once they have moved a troop or drawn a number.
  test.fails.each<Change>([
    ['where a crate is, up or down', (war) => (war.drops[0].y += 1)],
    ['where a troop is going', (war) => (war.troops[0].tx += 100)],
    ['what is in a tray', (war) => war.players[1].inv.barracks++],
    ['what is on offer', (war) => (war.players[1].offer = ['castle', 'wall'])],
    ['double time', (war) => (war.players[1].rush = 50)],
    ['how far training is', (war) => (war.structs[0].spawn = 0.5)],
    ['where a wall stands', (war) => (war.walls[0].x1 += 10)],
    ['an airstrike on its way', (war) => war.bombs.push({ id: 99, o: 0, x: 1, y: 1, at: 50 })],
    ['the river', (war) => (war.river[0][0] += 50)],
    ['how fast troops wade', (war) => (war.wade = 0.6)],
  ])('known gap: does not change at once with %s', (_, change) => {
    const war = fullWar();
    const before = mark(war);

    change(war);

    expect(mark(war)).not.toBe(before);
  });
});

/** What is kept of a war is text, and old saves lack what came later. */
const without = (war: State, ...names: (keyof State)[]): SavedState => {
  const saved = structuredClone(war) as Partial<State>;
  for (const name of names) delete saved[name];
  return saved as SavedState;
};

describe('a war from an older version', () => {
  test('gets everything that was not there yet', () => {
    const war = emptyWar();
    war.t = 40;
    const saved = without(
      war,
      ...(['coast', 'lakes', 'woods', 'hills', 'bridges', 'drops', 'bombs'] as const),
      ...(['nextDrop', 'crown', 'morrow', 'final', 'siegeAt'] as const),
    );

    expect(fit(saved)).toMatchObject({
      ...{ coast: [], lakes: [], woods: [], hills: [], bridges: [], drops: [], bombs: [] },
      ...{ nextDrop: 56, crown: -1, morrow: null, final: null, siegeAt: 0 },
    });
  });

  test('gives each player what they lacked', () => {
    const war: SavedState = structuredClone(emptyWar());
    for (const player of war.players) {
      delete player.team;
      delete player.spur;
      delete player.by;
      delete player.inv.strike;
    }

    const players = fit(war).players;

    expect(players.map((player) => player.team)).toEqual([0, 1]);
    for (const player of players) {
      expect(player).toMatchObject({ spur: 1, by: -1, rubble: [], inv: { strike: 0 } });
    }
  });

  test('keeps what it had, and is the same object', () => {
    const war = fullWar();
    war.players[1].rubble = [[1, 2, 3, 4]];
    war.players[0].rubble = [];
    const before = structuredClone(war);

    const fitted = fit(war);

    expect(fitted).toBe(war);
    expect(fitted).toEqual(before);
  });

  test('loses kinds of building and of country that are no more', () => {
    const war = emptyWar();
    addStruct(war, 'base', 0, 200, 200);
    addStruct(war, 'harbour' as 'castle', 0, 400, 200);
    war.place = ['sea' as 'mere', 'meadow'];

    fit(war);

    expect(war.structs.map((struct) => struct.k)).toEqual(['base']);
    expect(war.place).toEqual(['mere', 'meadow']);
  });

  test('has no boats: whoever was at sea is ashore, and the others go on', () => {
    const war = withLake(emptyWar());
    const [sailor, walker] = [addTroop(war, 0, 300, 400), addTroop(war, 0, 300, 420)];
    Object.assign(sailor, { x: 500, y: 400, sail: 1, wp: [[700, 400, 14, 1]] });
    Object.assign(walker, { sail: 0, wp: [[320, 420, 5]] });
    expect(war.lakes[0]).toBe(LAKE);

    fit(war);

    expect(deep(war, sailor.x, sailor.y)).toBe(false);
    expect([sailor.px, sailor.py, sailor.wp]).toEqual([sailor.x, sailor.y, null]);
    expect(walker).toMatchObject({ x: 300, y: 420, wp: [[320, 420, 5]] });
    expect([sailor, walker].some((troop) => 'sail' in troop)).toBe(false);
  });

  test('sends whoever was about to board ashore too', () => {
    const war = emptyWar();
    const troop = addTroop(war, 0, 300, 400);
    Object.assign(troop, { sail: 0, wp: [[700, 400, 14, 1]] });

    fit(war);

    expect(troop.wp).toBeNull();
  });
});
