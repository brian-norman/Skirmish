// Which sounds a war makes for whom (src/music/listening.ts and what it uses), by what `Music.counts` says was heard.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';
import type { SeenEvent } from '../../../src/seen.ts';
import * as Sim from '../../../src/sim.ts';
import type { State, Struct } from '../../../src/sim/types.ts';
import { emptyWar, teamWar } from '../sim/small-war.ts';
import { announcing, duel, opening, taking } from './made-up-events.ts';
import { freshMusic, pretendPage } from './pretend-page.ts';

const ME = 0;
const FRIEND = 1;
const FOE = 2;
const PLACE = { x: 500, y: 400 };
const FRAME = 1 / 30;

let Music: Awaited<ReturnType<typeof freshMusic>>;
beforeEach(async () => {
  pretendPage();
  Music = await freshMusic();
  Music.wake();
});
afterEach(() => void vi.unstubAllGlobals());

/** What is heard of these events in a war of three. */
function heardOf(...events: SeenEvent[]) {
  return heardIn(emptyWar(3), ...events);
}
function heardIn(war: State, ...events: SeenEvent[]) {
  Music.feed({ ...war, ev: events }, ME, { dt: FRAME });
  return Music.counts;
}

describe('events', () => {
  /** What happens, and how often each sound is heard then. */
  const cases: { what: string; event: SeenEvent; heard: Record<string, number> }[] = [
    { what: 'you take a castle', event: taking(ME, FOE, 'castle'), heard: { rise: 1 } },
    {
      what: 'you take a base from the crown',
      event: taking(ME, FOE, 'base', 4),
      heard: { base: 1, rise: 1, prize: 1 },
    },
    { what: 'you lose a barracks', event: taking(FOE, ME, 'barracks'), heard: { fall: 1 } },
    { what: 'others fight over a castle', event: taking(FOE, 1, 'castle'), heard: {} },
    {
      what: 'a crate is announced',
      event: announcing('rush'),
      heard: { drop: 1, chute: 1 },
    },
    { what: 'a siege crate is announced', event: announcing('siege'), heard: { call: 1 } },
    { what: 'you open a crate', event: opening(ME, 'rush'), heard: { crack: 1, open: 1 } },
    {
      what: 'a rival opens a crate',
      event: opening(FOE, 'rush'),
      heard: { crack: 1, robbed: 1 },
    },
    {
      what: 'a rival gets siege power',
      event: opening(FOE, 'siege'),
      heard: { crack: 1, besieged: 1 },
    },
    {
      what: 'your troops go over to a rival',
      event: opening(FOE, 'turncoat', ME),
      heard: { crack: 1, robbed: 1 },
    },
    { what: 'you wear the crown', event: { k: 'crown', o: ME, was: FOE }, heard: { crown: 1 } },
    { what: 'you lose the crown', event: { k: 'crown', o: FOE, was: ME }, heard: { uncrown: 1 } },
    { what: 'a rival wears the crown', event: { k: 'crown', o: FOE, was: 1 }, heard: { rival: 1 } },
    { what: 'nobody wears the crown', event: { k: 'crown', o: Sim.NOBODY, was: FOE }, heard: {} },
    { what: 'your last stand begins', event: { k: 'stand', o: ME, on: true, ...PLACE }, heard: { stand: 1 } },
    {
      what: 'your last stand is over',
      event: { k: 'stand', o: ME, on: false, ...PLACE },
      heard: { held: 1 },
    },
    { what: 'a last stand of a rival', event: { k: 'stand', o: FOE, on: true, ...PLACE }, heard: {} },
    { what: 'an airstrike lands', event: { k: 'boom', o: FOE, ...PLACE }, heard: { boom: 2 } }, // the blast and the drums
    { what: 'a rival builds', event: { k: 'build', o: FOE, ...PLACE }, heard: { raised: 1 } },
    { what: 'you build', event: { k: 'build', o: ME, ...PLACE }, heard: { build: 1 } },
    { what: 'your walls are mended', event: { k: 'mend', o: ME, n: 3 }, heard: { mend: 1 } },
    { what: 'somebody speaks', event: { k: 'say', o: FOE, text: 'Hm.', who: 'magpie' }, heard: { say: 1 } },
    { what: 'words without anybody', event: { k: 'say', o: FOE, text: 'Hm.' }, heard: {} },
  ];
  test.each(cases)('$what: $heard', ({ event, heard }) => {
    expect(heardOf(event)).toEqual(heard);
  });

  test("a friend's siege power is as good as your own", () => {
    const event = opening(FRIEND, 'siege');

    expect(heardIn(teamWar(0, 0, 1), event)).toEqual({ crack: 1, open: 1 });
  });

  // The trowel is heard for the walls of a rival too, which nobody asked for and nobody can see.
  test.fails("a rival's walls are mended without a sound", () => {
    expect(heardOf({ k: 'mend', o: FOE, n: 3 })).toEqual({});
  });
});

describe('a melee', () => {
  test('is at most four clashes, and three dice for your own duels', () => {
    const melee = Array.from({ length: 30 }, () => duel(ME, FOE));

    expect(heardOf(...melee)).toEqual({ clash: 4, dice: 3 });
  });

  test('has no dice when others fight', () => {
    expect(heardOf(duel(1, FOE))).toEqual({ clash: 1 });
  });

  test('is not heard again at once', () => {
    const war = { ...emptyWar(3), ev: [duel(1, FOE)] };

    Music.feed(war, ME, { dt: FRAME });
    Music.feed(war, ME, { dt: FRAME });

    expect(Music.counts).toEqual({ clash: 1 });
  });
});

describe('somebody', () => {
  const blast: SeenEvent = { k: 'boom', o: FOE, x: 9000, y: 9000 };

  test('far away hears the drums of an airstrike, but not the blast', () => {
    const cam = { ...PLACE, z: 1 };

    Music.feed({ ...emptyWar(3), ev: [blast] }, ME, { dt: FRAME, cam });

    expect(Music.counts).toEqual({ boom: 1 });
  });

  test('who only watches hears only the music', () => {
    Music.feed({ ...emptyWar(3), ev: [blast, duel(1, 2)] }, null, { dt: FRAME });

    expect(Music.counts).toEqual({});
  });
});

describe('without an event', () => {
  /** A building of `owner` in a war that has been listened to for a frame. */
  function listenedWar(owner: number): { war: State; struct: Struct } {
    const war = emptyWar(3);
    const struct = Sim.addStruct(war, 'barracks', owner, PLACE.x, PLACE.y);
    Music.feed(war, ME, { dt: FRAME });
    return { war, struct };
  }

  test('a bell rings when a rival is at one of your buildings, and not all the time', () => {
    const { war, struct } = listenedWar(ME);

    struct.capBy = FOE;
    for (let i = 0; i < 60; i++) Music.feed(war, ME, { dt: FRAME });

    expect(Music.counts).toEqual({ alarm: 1 });
  });

  test('every part of a dial that you fill is heard', () => {
    const { war, struct } = listenedWar(FOE);

    struct.capBy = ME;
    for (let part = 0; part <= 6; part++) {
      struct.cap = part / 6;
      Music.feed(war, ME, { dt: FRAME });
    }

    expect(Music.counts).toEqual({ gaining: 6 });
  });

  test('evening comes with a bell, once', () => {
    const { war } = listenedWar(ME);

    war.t = (Sim.RULES.evening / 24) * Sim.RULES.daySeconds + 0.01;
    Music.feed(war, ME, { dt: FRAME });
    Music.feed(war, ME, { dt: FRAME });

    expect(Music.counts).toEqual({ dusk: 1 });
  });

  test('nothing is heard while the game waits', () => {
    const { war, struct } = listenedWar(ME);

    struct.capBy = FOE;
    Music.feed(war, ME, { dt: FRAME, calm: true });

    expect(Music.counts).toEqual({});
  });
});

test('listening changes nothing about a war', () => {
  const war = Sim.create({ players: 4, seed: 3, human: false });
  for (let i = 0; i < 300; i++) Sim.step(war, FRAME);
  const before = JSON.stringify(war);

  Music.feed(war, ME, { dt: FRAME, cam: { ...PLACE, z: 1 } });

  expect(JSON.stringify(war)).toBe(before);
});
