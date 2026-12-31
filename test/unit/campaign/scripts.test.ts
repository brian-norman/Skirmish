// How characters move by the script: who is sent where, and when.
import { describe, expect, test } from 'vitest';
import * as Sim from '../../../src/sim.ts';
import type { MissionWar, Point, Segment } from '../../../src/sim.ts';
import type { March } from '../../../src/campaign.ts';
import { carryOff, dropCrate } from '../../../src/campaign/scripts/crates.ts';
import { flock } from '../../../src/campaign/scripts/flock.ts';
import { heist } from '../../../src/campaign/scripts/heist.ts';
import { column, pounce, raid } from '../../../src/campaign/scripts/marches.ts';
import { leaveTakenBuildings, raiseWall } from '../../../src/campaign/scripts/mason.ts';
import { swarm } from '../../../src/campaign/scripts/swarm.ts';
import { DAY } from '../../../src/campaign/time.ts';
import type { CharacterId } from '../../../src/campaign.ts';
import { addRow, eventsOf, idsOf, saidIn, sentTo, setClock, smallMission } from './small-mission.ts';

const HOME: Point = [1500, 1000];
const TARGET: Point = [300, 1000];

/** A field with the foe's base on the right and so many of its troops beside it. */
function foeAtHome(count: number, cast: CharacterId[] = ['magpie']) {
  const s = smallMission(cast);
  Sim.addStruct(s, 'base', 1, ...HOME);
  return { s, troops: addRow(s, 1, count, HOME[0] + 40, HOME[1] + 40) };
}

/** Ends every order: whoever was sent stands there idle. */
function arrive(s: MissionWar) {
  for (const troop of s.troops) {
    if (troop.moving) Object.assign(troop, { x: troop.tx, y: troop.ty, moving: false });
  }
}

describe('raid', () => {
  const MEET: Point = [1200, 1000];
  const march = (more: Partial<March> = {}): March => ({
    n: 10,
    x: TARGET[0],
    y: TARGET[1],
    meet: MEET,
    ...more,
  });

  test('gathers at nine, once a day, and sets off at noon', () => {
    const { s, troops } = foeAtHome(20);

    setClock(s, 0, 8);
    raid(s, () => march());
    expect(s.troops.some((troop) => troop.moving)).toBe(false);

    setClock(s, 0, 9);
    raid(s, () => march());
    expect(idsOf(sentTo(s, ...MEET))).toEqual(idsOf(troops.slice(0, 10))); // the nearest to home

    arrive(s);
    setClock(s, 0, 11);
    raid(s, () => march({ n: 3 }));
    expect(s.troops.some((troop) => troop.moving)).toBe(false);

    setClock(s, 0, 12);
    raid(s, () => march());
    expect(idsOf(sentTo(s, ...TARGET))).toEqual(idsOf(troops.slice(0, 10)));
    expect(s.mission.band).toEqual([]);
  });

  test('somebody always stays at home', () => {
    const { s } = foeAtHome(14);
    setClock(s, 0, 9);

    raid(s, () => march({ n: 99 }));

    expect(sentTo(s, ...MEET)).toHaveLength(8);
  });

  test.fails('nobody has to stay when a march says 0', () => {
    const { s } = foeAtHome(14);
    setClock(s, 0, 9);

    raid(s, () => march({ n: 99, home: 0 }));

    expect(sentTo(s, ...MEET)).toHaveLength(14);
  });

  test('whoever stands in a circle to keep, or at the target already, is left alone', () => {
    const { s } = foeAtHome(6);
    const guards = addRow(s, 1, 8, 800, 300);
    const there = addRow(s, 1, 8, TARGET[0] + 100, TARGET[1]);
    setClock(s, 0, 9);

    raid(s, () => march({ n: 99, home: 2, keep: [[800, 300, 60]] }));

    expect(sentTo(s, ...MEET)).toHaveLength(4);
    expect([...guards, ...there].some((troop) => troop.moving)).toBe(false);
  });

  test('with a second target the last two fifths go there', () => {
    const { s } = foeAtHome(20);
    const second: Point = [300, 300];
    setClock(s, 0, 9);
    raid(s, () => march({ x2: second[0], y2: second[1] }));
    arrive(s);

    setClock(s, 0, 12);
    raid(s, () => march());

    expect(sentTo(s, ...TARGET)).toHaveLength(6);
    expect(sentTo(s, ...second)).toHaveLength(4);
  });

  test('a day without a march is not asked about again', () => {
    const { s } = foeAtHome(20);
    let asked = 0;
    const nothing = () => {
      asked++;
      return undefined;
    };

    for (const hour of [9, 10, 11, 12]) {
      setClock(s, 0, hour);
      raid(s, nothing);
    }
    setClock(s, 1, 9);
    raid(s, nothing);

    expect(asked).toBe(2);
    expect(s.troops.some((troop) => troop.moving)).toBe(false);
  });

  test('others keep hours and notes of their own', () => {
    const { s } = foeAtHome(20, ['mason', 'magpie']);
    Sim.addStruct(s, 'base', 2, 1000, 300);
    addRow(s, 2, 12, 1040, 340);
    setClock(s, 0, 5);

    raid(s, () => march(), { o: 2, at: 4, go: 6 });

    expect(sentTo(s, ...MEET).every((troop) => troop.o === 2)).toBe(true);
    expect(s.mission.muster).toBeUndefined();
    expect(s.mission.pals?.[2]).toMatchObject({ muster: 0, off: [...TARGET, ...TARGET] });
  });
});

describe('column', () => {
  const form = (i: number): [number, number, number] => [5 + i, 1000, 500];

  test('forms up two hours before, and is handed over at its time', () => {
    const { s } = foeAtHome(3);

    s.t = DAY * (1 - 2.1 / 24);
    expect(column(s, [1, 2], form)).toBeNull();
    expect(s.troops).toHaveLength(3);

    s.t = DAY * (1 - 1.9 / 24);
    expect(column(s, [1, 2], form)).toBeNull();
    expect(column(s, [1, 2], form)).toBeNull();
    expect(s.troops).toHaveLength(8);

    s.t = DAY;
    expect(column(s, [1, 2], form)).toEqual(idsOf(s.troops.slice(3)));
    expect(s.mission.sent).toBe(1);
  });

  test('each is as the mission says, and after the last none come', () => {
    const { s } = foeAtHome(0);
    s.t = DAY * 3;

    expect(column(s, [1, 2], form)).toHaveLength(5);
    expect(column(s, [1, 2], form)).toHaveLength(6);
    expect(column(s, [1, 2], form)).toBeNull();
  });
});

describe('pounce', () => {
  test('sends whoever is free and nearest home, but for those who stay', () => {
    const { s, troops } = foeAtHome(12);
    troops[2].moving = true;

    pounce(s, 1, 3.4, ...TARGET, 4);

    expect(idsOf(sentTo(s, ...TARGET))).toEqual(idsOf([troops[5], troops[6], troops[7]]));
  });

  test('without a base nobody goes', () => {
    const s = smallMission();
    addRow(s, 1, 12, 1000, 1000);

    pounce(s, 1, 5, ...TARGET, 0);

    expect(s.troops.some((troop) => troop.moving)).toBe(false);
  });
});

describe('flock', () => {
  const CRATE: Point = [900, 1000];

  test('sends a small band after a crate, and leaves the first six at home', () => {
    const { s, troops } = foeAtHome(20);
    const crate = dropCrate(s, 'reinforce', CRATE);

    flock(s, 1);

    expect(s.mission.jobs).toMatchObject([{ k: 'crate', id: crate.id, x: 900, y: 1000 }]);
    expect(sentTo(s, ...CRATE)).toHaveLength(5);
    expect(troops.slice(0, 6).some((troop) => troop.moving)).toBe(false);
  });

  test('looks round only every so often', () => {
    const { s } = foeAtHome(20);
    dropCrate(s, 'reinforce', CRATE);
    s.n = 44;

    flock(s, 1);

    expect(s.mission.jobs).toBeUndefined();
  });

  test('on easy it waits until a crate has landed', () => {
    const { s } = foeAtHome(20);
    const crate = dropCrate(s, 'reinforce', CRATE);

    flock(s, 0.8);
    expect(s.mission.jobs).toEqual([]);

    s.t = crate.at;
    flock(s, 0.8);
    expect(s.mission.jobs).toHaveLength(1);
  });

  test('leaves a hoard alone, and a crate that a friend is fetching', () => {
    const { s } = foeAtHome(20, ['magpie', 'post']);
    s.players[2].team = 1;
    dropCrate(s, 'reinforce', CRATE, 0);
    dropCrate(s, 'reinforce', [900, 400]);
    const [friend] = addRow(s, 2, 1, 900, 200);
    Sim.order(s, 2, [friend.id], 900, 400);

    flock(s, 1);

    expect(s.mission.jobs).toEqual([]);
  });

  test('brings more than whoever it sees, but does not see those in a forest', () => {
    const inTheOpen = foeAtHome(40).s;
    const inTheTrees = foeAtHome(40).s;
    inTheTrees.woods = [[...CRATE, 60]];
    for (const s of [inTheOpen, inTheTrees]) {
      dropCrate(s, 'reinforce', CRATE);
      for (const troop of addRow(s, 0, 6, CRATE[0] - 3, CRATE[1])) troop.land = s.woods.length;
      flock(s, 1);
    }

    expect(inTheOpen.mission.jobs?.[0].ids).toHaveLength(10); // 6 times 1.4, rounded up, and one
    expect(inTheTrees.mission.jobs?.[0].ids).toHaveLength(5);
  });

  test('goes for a building away from any base from its day on, by way of the trees', () => {
    const { s } = foeAtHome(20);
    Sim.addStruct(s, 'base', 0, 300, 300);
    Sim.addStruct(s, 'barracks', 0, 400, 300); // too near to it
    const lonely = Sim.addStruct(s, 'barracks', 0, 600, 1400);
    s.woods = [[600, 1200, 50]];

    flock(s, 1, { from: 1 });
    expect(s.mission.jobs).toEqual([]);

    s.t = DAY;
    flock(s, 1, { from: 1, most: 3 });
    expect(s.mission.jobs).toMatchObject([{ k: 'post', id: lonely.id, via: [600, 1200] }]);
    expect(sentTo(s, 600, 1200)).toHaveLength(6);

    arrive(s);
    flock(s, 1, { from: 1, most: 3 });
    expect(s.mission.jobs?.[0].via).toBeNull();
    expect(sentTo(s, 600, 1400)).toHaveLength(6);
  });

  test('goes for bases only when it is bold', () => {
    const { s } = foeAtHome(20);
    const base = Sim.addStruct(s, 'base', 0, 300, 300);

    flock(s, 1);
    expect(s.mission.jobs).toEqual([]);

    flock(s, 1, { bold: true });
    expect(s.mission.jobs).toMatchObject([{ k: 'post', id: base.id }]);
  });

  test('a band flies home without a word once its crate is gone', () => {
    const { s } = foeAtHome(20);
    dropCrate(s, 'reinforce', CRATE);
    flock(s, 1);
    s.drops = [];

    flock(s, 1);

    expect(s.mission.jobs).toEqual([]);
    expect(sentTo(s, HOME[0] + 50, HOME[1] + 50)).toHaveLength(5);
    expect(saidIn(s)).toEqual([]);
  });

  test('a band that is outnumbered flies home, and the Magpie has a word for it once', () => {
    const { s } = foeAtHome(20);
    dropCrate(s, 'reinforce', CRATE);
    flock(s, 1);
    addRow(s, 0, 20, ...CRATE);

    flock(s, 1);

    expect(s.mission.jobs).toEqual([]);
    expect(sentTo(s, HOME[0] + 50, HOME[1] + 50)).toHaveLength(5);
    expect(saidIn(s)).toEqual(['Magpie: “I was just leaving.”']);
  });
});

describe('heist', () => {
  const WAGON: Point = [900, 1000];
  function wagonInTheField(count: number) {
    const { s } = foeAtHome(count);
    const wagon = dropCrate(s, 'wagon', WAGON);
    s.t = wagon.at;
    return { s, wagon };
  }

  test('a band goes for a wagon that nobody has', () => {
    const { s } = wagonInTheField(20);

    heist(s, 1, 1);

    expect(sentTo(s, ...WAGON)).toHaveLength(7);
  });

  test('not long before it lands, nor for a crate', () => {
    const { s, wagon } = wagonInTheField(20);
    dropCrate(s, 'reinforce', [600, 600]);
    s.t = wagon.at - 6;

    heist(s, 1, 1);

    expect(s.troops.some((troop) => troop.moving)).toBe(false);
  });

  test('it takes more when rivals are with it, and nobody goes if there are not enough or `cap` forbids', () => {
    const sent = (count: number, cap: number) => {
      const { s } = wagonInTheField(count);
      addRow(s, 0, 8, ...WAGON);
      heist(s, 1, 1, { cap });
      return s.troops.filter((troop) => troop.moving).length;
    };

    expect(sent(30, 17)).toBe(18); // 8 times 1.35, rounded up, and six, and one to spare
    expect(sent(22, 17)).toBe(0);
    expect(sent(30, 16)).toBe(0);
  });

  test('nobody else goes once enough are on their way', () => {
    const { s } = wagonInTheField(20);
    heist(s, 1, 1);

    heist(s, 1, 1);

    expect(s.troops.filter((troop) => troop.moving)).toHaveLength(7);
  });
});

describe('dropCrate', () => {
  test('a crate for everyone is announced, and lands later', () => {
    const s = smallMission();
    s.t = 100;

    const crate = dropCrate(s, 'strike', [400, 500]);

    expect(crate).toEqual({ id: crate.id, k: 'strike', x: 400, y: 500, at: 108, capBy: -1, cap: 0 });
    expect(s.drops).toEqual([crate]);
    expect(eventsOf(s, 'drop')).toEqual([{ k: 'drop', x: 400, y: 500, kind: 'strike' }]);
  });

  test("somebody's hoard lies there already, and nothing is said of it", () => {
    const s = smallMission();
    s.t = 100;

    expect(dropCrate(s, 'strike', [400, 500], 0)).toMatchObject({ at: 100, own: 0 });
    expect(s.ev).toEqual([]);
  });
});

describe('carryOff', () => {
  const LAP: Point[] = [
    [400, 400],
    [1000, 400],
    [1000, 1000],
  ];
  function stolen() {
    const s = smallMission();
    const crate = dropCrate(s, 'reinforce', [980, 420], 1);
    const thieves = addRow(s, 1, 6, 1100, 420);
    s.t = 10;
    return { s, crate, thieves };
  }

  test('the nearest take it, and go to the nearest place on their round', () => {
    const { s, crate, thieves } = stolen();

    expect(carryOff(s, crate, LAP, 4)).toBe(true);

    expect(crate.band).toEqual(idsOf(thieves.slice(0, 4)));
    expect(crate.leg).toBe(1);
    expect(sentTo(s, ...LAP[1])).toHaveLength(4);
    expect(crate.x).toBeCloseTo(982, 1); // after them, two at a time
  });

  test('at a place they rest a while before they go to the next', () => {
    const { s, crate, thieves } = stolen();
    carryOff(s, crate, LAP, 4);
    for (const thief of thieves) Object.assign(thief, { x: 1000, y: 400, moving: false });
    s.t = 20;

    carryOff(s, crate, LAP, 4);
    expect(crate.leg).toBe(2);
    expect(sentTo(s, ...LAP[2])).toHaveLength(0);

    s.t = 23.1;
    carryOff(s, crate, LAP, 4);
    expect(sentTo(s, ...LAP[2])).toHaveLength(4);
  });

  test('it is over when nobody of the band is left, although there are others', () => {
    const { s, crate, thieves } = stolen();
    carryOff(s, crate, LAP, 4);
    s.troops = thieves.slice(4);

    expect(carryOff(s, crate, LAP, 4)).toBe(false);
    expect(carryOff(s, crate, LAP, 4)).toBe(false);
  });
});

describe('raiseWall', () => {
  const pieces: Segment[] = [0, 40, 80].map((x) => ({ x1: 1000 + x, y1: 500, x2: 1040 + x, y2: 500 }));

  test('puts up a piece a second, each in turn, and takes none from the tray', () => {
    const { s } = foeAtHome(0, ['mason']);
    s.players[1].inv.wall = 0;

    for (s.n = 0; s.n < 60; s.n++) raiseWall(s, pieces);

    expect(s.walls).toMatchObject(pieces.slice(0, 2));
    expect(s.players[1].inv.wall).toBe(0);
  });

  test('passes over a piece that has no room', () => {
    const { s } = foeAtHome(0, ['mason']);
    Sim.addStruct(s, 'barracks', 0, 980, 500);

    raiseWall(s, pieces);

    expect(s.walls).toMatchObject([pieces[1]]);
  });
});

describe('leaveTakenBuildings', () => {
  function taken() {
    const { s } = foeAtHome(0, ['mason']);
    leaveTakenBuildings(s); // notes what the Mason has from the start
    const house = Sim.addStruct(s, 'barracks', 1, 600, 600);
    const crew = addRow(s, 1, 4, 620, 600);
    s.ev.push({ k: 'take', id: house.id, x: 600, y: 600, o: 1, was: 0, b: 'barracks', prize: 0 });
    return { s, house, crew };
  }

  test('what is taken stands empty, and the crew goes home', () => {
    const { s, house, crew } = taken();

    leaveTakenBuildings(s);

    expect(house.o).toBe(Sim.NOBODY);
    expect(idsOf(sentTo(s, HOME[0], HOME[1] + 60, 120))).toEqual(idsOf(crew));
    expect(saidIn(s)).toEqual(['Mason: “Shoddy work. Leave it.”']);
  });

  test('the Mason keeps what was theirs from the start', () => {
    const { s } = foeAtHome(0, ['mason']);
    const base = s.structs[0];
    s.ev.push({ k: 'take', id: base.id, x: base.x, y: base.y, o: 1, was: 0, b: 'base', prize: 0 });

    leaveTakenBuildings(s);

    expect(base.o).toBe(1);
  });

  test.fails('it happens once, also when several steps run before the events are read', () => {
    const { s, house } = taken();
    leaveTakenBuildings(s);
    house.o = 0; // the player is quick to walk in

    leaveTakenBuildings(s);

    expect(house.o).toBe(0);
  });
});

describe('swarm', () => {
  const HIVES: Point[] = [
    [1200, 1000],
    [700, 1000],
  ];
  function hives(count = 20) {
    const { s, troops } = foeAtHome(count, ['bees']);
    for (const [x, y] of HIVES) Sim.addStruct(s, 'barracks', 1, x, y);
    setClock(s, 0, 8);
    return { s, troops };
  }

  test('stays at home while nothing is wrong', () => {
    const { s } = hives();

    swarm(s, 1, HIVES, 4);

    expect(s.troops.some((troop) => troop.moving)).toBe(false);
  });

  test('comes out to the nearest spot in need, all but a few', () => {
    const { s, troops } = hives();
    for (const [x, y] of HIVES) addRow(s, 0, 1, x + 100, y);

    swarm(s, 1, HIVES, 4);

    expect(idsOf(sentTo(s, ...HIVES[0]))).toEqual(idsOf(troops.slice(4)));
    expect(s.mission.to).toBe('1200,1000');
  });

  test('a spot that is lost needs them too', () => {
    const { s } = hives();
    s.structs[2].o = 0;

    swarm(s, 1, HIVES, 4);

    expect(s.mission.to).toBe('700,1000');
  });

  test('a handful does not set out', () => {
    const { s } = hives(9);
    addRow(s, 0, 1, 1300, 1000);

    swarm(s, 1, HIVES, 4);

    expect(s.troops.some((troop) => troop.moving)).toBe(false);
    expect(s.mission.out).toBeUndefined();
  });

  test('goes home to bed', () => {
    const { s } = hives();
    addRow(s, 0, 1, 1300, 1000);
    swarm(s, 1, HIVES, 4);
    arrive(s);
    setClock(s, 0, 17);

    swarm(s, 1, HIVES, 4);

    expect(sentTo(s, ...HOME, 120)).toHaveLength(16);
    expect(s.mission).toMatchObject({ out: [], to: null });
  });
});
