// The siege crate of the endgame: where and when it lands, and what it brings to whoever holds it.
import './other-rules.ts';
import { beforeAll, describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { State } from '../../../src/sim.ts';
import { ofKind, run, SECOND, send } from '../../support/staged-war.ts';
import { addSquad, warOnDay } from './endgame-war.ts';

const { RULES } = Sim;
const FINAL = RULES.final;
/** From the beginning of the endgame until the first crate is announced, in seconds, and a little more. */
const UNTIL_ANNOUNCED = FINAL.first - FINAL.fall + 2.5;

const siegeCrateOf = (s: State) => s.drops.find((drop) => drop.k === 'siege');

/** For everyone alive, how long the way from their base to the siege crate is. */
function waysToCrate(s: State) {
  const crate = siegeCrateOf(s)!; // whoever asks has made sure of it
  return s.structs
    .filter((struct) => struct.k === 'base')
    .map((base) => Sim.quickest(s, base.x, base.y, crate.x, crate.y).cost);
}
const longest = (ways: number[]) => Math.max(...ways);
const shortest = (ways: number[]) => Math.min(...ways);

describe('in a stand-off between three or four', () => {
  const COUNTRIES = 30;
  let wars: State[];

  beforeAll(() => {
    wars = Array.from({ length: COUNTRIES }, (_, i) => {
      const seed = i + 1;
      const s = Sim.create({ players: 3 + (seed % 2), seed, human: false });
      s.final = s.t;
      s.siegeAt = s.t + FINAL.first;
      run(s, UNTIL_ANNOUNCED);
      return s;
    });
  });

  test('one comes in every country', () => {
    expect(wars.filter((s) => !siegeCrateOf(s))).toEqual([]);
  });

  test('it is about as far from all of them', () => {
    const fair = wars.filter((s) => {
      const seconds = waysToCrate(s).map((way) => way / RULES.troop.speed);
      return longest(seconds) < 1e6 && longest(seconds) - shortest(seconds) < 10;
    });

    expect(fair.length).toBeGreaterThanOrEqual(25);
  });
});

describe('with two left', () => {
  const COUNTRIES = 40;
  let wars: State[];

  beforeAll(() => {
    wars = Array.from({ length: COUNTRIES }, (_, i) => {
      const seed = i + 1;
      const s = Sim.create({ players: 2 + (seed % 3), seed, human: false });
      for (const player of s.players.slice(2)) {
        player.alive = false;
        s.structs = s.structs.filter((struct) => struct.o !== player.id);
      }
      s.day = FINAL.from;
      s.t = s.day * RULES.daySeconds + 1;
      run(s, UNTIL_ANNOUNCED);
      return s;
    });
  });

  test('one comes in every country, on dry land that both can reach', () => {
    for (const s of wars) {
      const crate = siegeCrateOf(s);
      expect(crate).toBeDefined();
      expect(Sim.deep(s, crate!.x, crate!.y)).toBe(false);
      expect(waysToCrate(s)).toHaveLength(2);
      expect(longest(waysToCrate(s))).toBeLessThan(1e8);
    }
  });

  test('it is about as far from both', () => {
    const fair = wars.filter((s) => {
      const ways = waysToCrate(s);
      return (longest(ways) - shortest(ways)) / longest(ways) < 0.15;
    });

    expect(fair.length).toBeGreaterThanOrEqual(COUNTRIES * 0.9);
  });
});

describe('in a duel', () => {
  /** The endgame has just begun, and the first crate is announced. */
  function announceCrate() {
    const s = warOnDay(FINAL.from);
    const announced = ofKind(run(s, 6), 'drop');
    return { s, announced, crate: s.drops[0] };
  }

  /** Five of player 0 are there when it lands, and hold it until it is open. */
  function openCrate() {
    const { s, crate } = announceCrate();
    addSquad(s, 0, 5, [crate.x - 20, crate.y - 10]);
    s.t = crate.at;
    const [opened] = ofKind(
      run(s, 30, () => s.drops.length === 0),
      'open',
    );
    return { s, opened, seconds: s.t - crate.at };
  }

  /** The three days after that, in which nobody goes for a crate. */
  function threeDaysLater() {
    const { s } = openCrate();
    s.troops = [];
    const landings = new Set<number>();
    const happened = run(s, 3 * RULES.daySeconds, () => {
      for (const drop of s.drops) landings.add(drop.at);
      s.drops = s.drops.filter((drop) => s.t < drop.at + 5);
    });
    return { s, landings: [...landings], happened };
  }

  test('it is announced well ahead', () => {
    const { s, announced, crate } = announceCrate();

    expect(announced.map((event) => event.kind)).toEqual(['siege']);
    expect(crate.at - s.t).toBeGreaterThan(FINAL.fall - 3);
  });

  test('holding it brings troops and siege power', () => {
    const { s, opened, seconds } = openCrate();

    expect(opened.o).toBe(0);
    expect(Math.abs(seconds - FINAL.open)).toBeLessThan(0.2);
    expect(Sim.troopCount(s, 0)).toBe(5 + FINAL.troops);
    expect(Sim.sieging(s, 0)).toBe(true);
    expect(Sim.sieging(s, 1)).toBe(false);
  });

  test('then one lands every dawn', () => {
    const { landings } = threeDaysLater();

    expect(landings).toHaveLength(3);
    expect(landings.filter((at) => at % RULES.daySeconds !== 0)).toEqual([]);
  });

  test('siege power runs out, and everyone is told once', () => {
    const { s, happened } = threeDaysLater();

    expect(ofKind(happened, 'spent')).toHaveLength(1);
    expect(Sim.sieging(s, 0)).toBe(false);
  });
});

test('siege power breaks a wall about four times as fast', () => {
  /** How long one troop takes to break through a wall in its way, in seconds. */
  const secondsToBreak = (hasSiegePower: boolean) => {
    const s = warOnDay(1);
    s.walls = [];
    if (hasSiegePower) s.players[0].siege = 1e9;
    Sim.addWall(s, 1, 700, 480, 700, 520);
    const [troop] = addSquad(s, 0, 1, [680, 500]);
    send(s, 0, [troop], [760, 500]);
    // It goes on to either side, too far to walk round.
    for (const y of [440, 400, 520, 560]) Sim.addWall(s, 1, 700, y, 700, y + 40);
    let steps = 0;
    run(s, 90, () => {
      steps++;
      return s.walls.length < 5;
    });
    return steps / SECOND;
  };
  const ratio = secondsToBreak(false) / secondsToBreak(true);

  expect(ratio).toBeGreaterThan(3);
  expect(ratio).toBeLessThan(5);
});
