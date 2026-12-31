// How evenly an online war runs on a good and on a bad line: the real net.ts and war.ts, with made-up time and a stand-in for the rules, so ten minutes take a moment.
// To compare with the net.ts of another copy of the game: NET=/path/to/src/net.ts npx vitest run pace
import { beforeAll, describe, expect, test, vi } from 'vitest';
import type { Net as OnlinePlay } from '../../src/net.ts';
import type { CatchUp, OneOf, TurnNews, WarBegins, WarOrder, WarSettings } from '../../src/protocol.ts';
import type { Peer, RelayApi, Room, Word } from '../../src/relay-client.ts';
import * as Sim from '../../src/sim.ts';
import type { Command } from '../../src/sim.ts';
import { War } from '../../worker/war.ts';

type NetModule = typeof import('../../src/net.ts');
type Net = typeof OnlinePlay;
type News = OneOf<TurnNews | WarBegins | { sync: CatchUp }>;

const MINUTES = 10;
/** Frames before the war has settled, which are not judged. */
const FIRST_FRAMES = 180;
/** A picture that moves less than this share of the time that passed stands still. */
const HARDLY_MOVES = 0.3;
/** Standing still for longer than this is a stop, in seconds. */
const NOTICEABLE = 0.1;

/** All in ms. */
interface Line {
  /** One way. */
  delay: number;
  /** How much later than that a message can be. */
  variation: number;
  /** How often one is held up, a share, and for how long. */
  holdUps: number;
  holdUp: number;
}
const LINES = {
  wifi: { delay: 20, variation: 10, holdUps: 0, holdUp: 0 },
  mobile: { delay: 50, variation: 60, holdUps: 0.004, holdUp: 250 },
  poor: { delay: 90, variation: 150, holdUps: 0.01, holdUp: 400 },
} satisfies Record<string, Line>;
type LineName = keyof typeof LINES;

/** Numbers from 0 to 1 by chance, the same ones every time. */
function madeUpChance(seed: number) {
  let last = seed;
  return () => {
    last = (last * 16807) % 2147483647;
    return last / 2147483647;
  };
}

/** Time that passes only when it is told to, and what is to happen when. All in ms. */
function madeUpTime() {
  let now = 0;
  const jobs: { due: number; job: () => void }[] = [];
  const at = (due: number, job: () => void) => {
    let i = jobs.length;
    while (i > 0 && jobs[i - 1].due > due) i--;
    jobs.splice(i, 0, { due, job });
  };
  const every = (job: () => void, ms: number) => {
    const goOn = () => {
      job();
      at(now + ms, goOn);
    };
    at(now + ms, goOn);
  };
  const passUntil = async (until: number) => {
    while (jobs.length > 0 && jobs[0].due <= until) {
      const { due, job } = jobs.shift()!;
      now = due;
      job();
      // Whoever waited for a promise goes on before the next.
      for (let i = 0; i < 3; i++) await null;
    }
    now = until;
  };
  return { now: () => now, at, every, passUntil };
}
type Time = ReturnType<typeof madeUpTime>;

// net.ts lives by the browser's clock and timers. Here these are made up, so that ten minutes take a moment. Vitest's own fake timers
// would do, were they not far too slow for a hundred thousand of them with promises in between.
function pretendBrowser({ now, at, every }: Time) {
  vi.stubGlobal('performance', { now });
  vi.spyOn(Date, 'now').mockImplementation(now);
  vi.stubGlobal('setTimeout', (job: () => void, ms: number) => at(now() + ms, job));
  vi.stubGlobal('setInterval', every);
  vi.stubGlobal('clearTimeout', () => {});
  vi.stubGlobal('document', { hidden: false, addEventListener() {} });
  vi.stubGlobal('addEventListener', () => {});
}
function realAgain() {
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
}

// Every ride gets a net.ts of its own, as if the page had just been opened. It starts its timers as it loads, so the browser has to be there by then.
async function freshNet(file?: string): Promise<Net> {
  vi.resetModules();
  // Ours by its name, so that vitest --changed knows that this test needs it.
  const loaded: NetModule = await (file ? import(file) : import('../../src/net.ts'));
  return loaded.Net;
}

const SETTINGS: WarSettings = {
  seed: 1,
  seats: [
    ['me', 0, 'Me', 0],
    ['you', 1, 'You', 1],
  ],
  bots: 0,
  level: 'normal',
  mode: 'free',
};
const PEOPLE: Peer[] = [
  { peer: 'me', presence: {}, sameTab: true },
  {
    peer: 'you',
    presence: { v: 3, lead: 1, set: { seats: SETTINGS.seats, bots: 0, level: 'normal', mode: 'free' } },
    sameTab: false,
  },
];

/** What arrives of a message. */
const asSent = <Message>(message: Message): Message => JSON.parse(JSON.stringify(message));

/** A room at the other end of a line, with a relay in it that keeps the clock of a war once it is opened. */
function roomAtEndOf(line: Line, time: Time, chance: () => number) {
  /** When the last message arrives that was sent to the page, and to the relay. */
  const lastArrival = { page: 0, relay: 0 };
  let war: War | null = null;
  let isFollowed = false;
  let heardAt = 0;
  let listener: (word: Word) => void = () => {};

  /** Messages can be late, but come in order. */
  const deliver = (to: keyof typeof lastArrival, arrive: () => void) => {
    const usual = time.now() + line.delay + chance() * line.variation;
    const arrival = usual + (chance() < line.holdUps ? line.holdUp : 0);
    lastArrival[to] = Math.max(lastArrival[to], arrival);
    time.at(lastArrival[to], arrive);
  };
  const tellPage = (news: News) => {
    const sent = asSent(news);
    deliver('page', () => {
      heardAt = time.now();
      listener(sent);
    });
  };
  const takeOrder = (order: WarOrder) => {
    if (!war) return;
    if (order.sync) {
      isFollowed = true;
      tellPage({ sync: war.since(order.sync.at) });
    }
    if (order.c) war.command(0, ...order.c);
    war.heard.fill(time.now());
  };

  const room = {
    key: 'k',
    war: null,
    peers: () => PEOPLE,
    presence: async () => {},
    leave: async () => {},
    post() {},
    onPost() {},
    onPeers() {},
    onWords(newListener: typeof listener) {
      listener = newListener;
    },
    quiet: () => (time.now() - heardAt) / 1000,
    redial() {},
    ping() {},
    order(order: WarOrder) {
      const sent = asSent(order);
      deliver('relay', () => takeOrder(sent));
      return true;
    },
    // `as`: net/ asks no more than this of a room.
  } as unknown as Room;

  /** The other one opens a war. */
  const openWar = () => {
    const opened = new War({ w: 'meyou000001', go: SETTINGS, seats: ['me', 'you'] }, 'you', time.now());
    war = opened;
    time.every(() => {
      for (const turn of opened.due(time.now()) ?? []) if (isFollowed) tellPage(turn);
    }, 5);
    tellPage({ war: { w: opened.id, by: 'you', go: SETTINGS } });
    return opened;
  };
  return { room, openWar };
}

/** Goes into the room, and waits until the war there has begun. */
async function enterWar(net: Net, time: Time, openWar: () => War) {
  let hasBegun = false;
  net.cb.start = () => {
    hasBegun = true;
  };
  net.open();
  await time.passUntil(50);
  net.join('abcd', { name: 'Me', color: 0 });
  await time.passUntil(1000);
  if (net.phase !== 'lobby') throw new Error(`not in the room: ${net.phase}`);
  const war = openWar();
  while (!hasBegun) await time.passUntil(time.now() + 10);
  return war;
}

/** Watches the picture of a war from frame to frame. */
function watchPicture() {
  const seen = { stops: 0, secondsStill: 0, jumpsBack: 0 };
  let last = 0;
  let still = 0;
  /** `shown`: the moment of the war that is on the screen. `elapsed`: real seconds since the last frame. */
  const onFrame = (shown: number, elapsed: number, isJudged: boolean) => {
    const moved = shown - last;
    last = shown;
    if (!isJudged) return;
    if (moved < -1e-6) seen.jumpsBack++;
    if (moved < elapsed * HARDLY_MOVES) {
      const wasStop = still > NOTICEABLE;
      still += elapsed;
      if (still > NOTICEABLE && !wasStop) seen.stops++;
    } else {
      if (still > NOTICEABLE) seen.secondsStill += still;
      still = 0;
    }
  };
  return { seen, onFrame };
}

interface Ride {
  stopsPerMinute: number;
  /** How long the picture stood still, in ms for each second. */
  still: number;
  jumpsBack: number;
  /** How long it takes in the middle until an order of ours is carried out, in ms. */
  lag: number;
  ordersLost: number;
}

/** Plays an online war on such a line, and gives an order now and then. */
async function ride(name: LineName, file?: string): Promise<Ride> {
  const chance = madeUpChance(11);
  const time = madeUpTime();
  const { room, openWar } = roomAtEndOf(LINES[name], time, chance);
  pretendBrowser(time);
  const net = await freshNet(file);

  /** For each order that was carried out, how long that took. */
  const lags: number[] = [];
  const relay: RelayApi = { connected: () => true, join: async () => room };
  Object.assign(net.parts, {
    Relay: { find: async () => relay },
    AI: { step() {}, LEVELS: { normal: 1 } },
    Sim: {
      ...Sim,
      mark: () => 1,
      step(s, elapsed) {
        s.t += elapsed;
      },
      apply(_s, _seat, command) {
        const [, sentAt] = command as Extract<Command, ['go', ...unknown[]]>; // all that is sent below
        lags.push(time.now() - sentAt);
        return true;
      },
    } satisfies Net['parts']['Sim'],
  });
  await enterWar(net, time, openWar);

  const s = Sim.blank({ players: 2, w: 1000, h: 1000 });
  for (const player of s.players) player.ai = false;
  const { seen, onFrame } = watchPicture();
  const begin = time.now();
  let before = begin;
  let ordersSent = 0;
  for (let frame = 1; time.now() < begin + MINUTES * 60_000; frame++) {
    // Sixty frames a second, a little uneven.
    await time.passUntil(begin + (frame * 1000) / 60 + chance() * 2);
    const now = time.now();
    if (frame % 97 === 0) {
      ordersSent++;
      net.send(['go', now, 0, '*']);
    }
    const elapsed = (now - before) / 1000;
    before = now;
    const share = net.drive(s, elapsed, () => {});
    onFrame(s.t - (1 - share) / 30, elapsed, frame >= FIRST_FRAMES);
  }

  const settledLags = lags.slice(2).sort((a, b) => a - b);
  return {
    stopsPerMinute: seen.stops / MINUTES,
    still: (seen.secondsStill / (MINUTES * 60)) * 1000,
    jumpsBack: seen.jumpsBack,
    lag: settledLags[Math.floor(settledLags.length / 2)],
    ordersLost: ordersSent - lags.length,
  };
}

const inWords = (name: LineName, { stopsPerMinute, still, jumpsBack, lag }: Ride) =>
  `on a ${name} line the war stops ${stopsPerMinute.toFixed(1)} times a minute (${still.toFixed(1)} ms a second), jumps back ${jumpsBack} times, and an order takes ${lag.toFixed(0)} ms`;

describe.each<{ line: LineName; mostStops: number; longestLag: number }>([
  { line: 'wifi', mostStops: 0.1, longestLag: 400 },
  { line: 'mobile', mostStops: 1, longestLag: 600 },
  { line: 'poor', mostStops: 3, longestLag: 900 },
])('ten minutes on a $line line', ({ line, mostStops, longestLag }) => {
  const measure = (file?: string) => ride(line, file).finally(realAgain);
  let result: Ride;

  beforeAll(async () => {
    result = await measure();
    const { NET } = process.env;
    if (!NET) return;
    console.log(`ours:   ${inWords(line, result)}\ntheirs: ${inWords(line, await measure(NET))}`);
  });

  test('the war never jumps back', () => {
    expect(result.jumpsBack).toBe(0);
  });

  test('no more than two orders are lost', () => {
    expect(result.ordersLost).toBeLessThan(3);
  });

  test(`it stops ${mostStops} times a minute at most`, () => {
    expect(result.stopsPerMinute, inWords(line, result)).toBeLessThanOrEqual(mostStops);
  });

  test(`an order takes less than ${longestLag} ms`, () => {
    expect(result.lag, inWords(line, result)).toBeLessThan(longestLag);
  });
});
