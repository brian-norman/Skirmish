// How evenly an online war runs on a good and on a bad line: the real net.ts and war.ts, with made-up time and a stand-in for the rules, so ten minutes take a moment.
// node test/pace.js [the net.ts of another copy of the game, to compare with]
import path from 'node:path';
import { pathToFileURL } from 'node:url';
import { War } from '../worker/war.ts';

const root = path.join(import.meta.dirname, '..');
const ok = (n, v) => {
  console.log(v ? 'ok  ' : 'FAIL', 'pace:', n);
  if (!v) process.exitCode = 1;
};
const LINES = {
  // ms one way, how much that varies, how often a message is held up and for how long
  wifi: [20, 10, 0, 0],
  mobile: [50, 60, 0.004, 250],
  poor: [90, 150, 0.01, 400],
};
const dice = (n) => () => (n = (n * 16807) % 2147483647) / 2147483647;

// net.ts lives by the browser's clock and timers. Here these are made up, so that ten minutes take a moment.
function pretendBrowser({ now, setTimeout, setInterval }) {
  Object.defineProperty(globalThis, 'performance', { value: { now }, configurable: true });
  Date.now = now;
  Object.assign(globalThis, {
    setTimeout,
    setInterval,
    clearTimeout() {},
    document: { hidden: false, addEventListener() {} },
    addEventListener() {},
  });
}
// Every ride gets a net.ts of its own, as if the page had just been opened: a different address makes a new copy.
let rides = 0;
const freshNet = async (file) => (await import(`${pathToFileURL(file)}?ride=${++rides}`)).Net;

async function ride(line, secs, file) {
  const [base, vary, odds, held] = LINES[line],
    rnd = dice(11);
  let now = 0,
    words,
    last = [0, 0];
  const jobs = [];
  const at = (t, f) => {
      let i = jobs.length;
      while (i && jobs[i - 1][0] > t) i--;
      jobs.splice(i, 0, [t, f]);
    },
    pass = (way, f) =>
      at((last[way] = Math.max(last[way], now + base + rnd() * vary + (rnd() < odds ? held : 0))), f); // late, but in order
  const every = (f, ms) => {
      const go = () => {
        f();
        at(now + ms, go);
      };
      at(now + ms, go);
    },
    go = {
      seed: 1,
      seats: [
        ['me', 0, 'Me', 0],
        ['you', 1, 'You', 1],
      ],
      bots: 0,
      level: 'normal',
      mode: 'free',
    };
  let war = null,
    on = false,
    heard = 0;
  const copy = (m) => JSON.parse(JSON.stringify(m)),
    tell = (m) => {
      m = copy(m);
      pass(0, () => {
        heard = now;
        words(m);
      });
    };
  const G = {
    key: 'k',
    war: null,
    peers: () => [
      { peer: 'me', presence: {}, sameTab: true },
      {
        peer: 'you',
        presence: { v: 3, lead: 1, set: { seats: go.seats, bots: 0, level: 'normal', mode: 'free' } },
      },
    ],
    presence: async () => {},
    leave: async () => {},
    post() {},
    onPost() {},
    onPeers() {},
    onWords(f) {
      words = f;
    },
    quiet: () => (now - heard) / 1000,
    redial() {},
    ping() {},
    order(m) {
      m = copy(m);
      pass(1, () => {
        if (m.sync) {
          on = true;
          tell({ sync: war.since(m.sync.at) });
        }
        if (m.c) war.command(0, ...m.c);
        war.heard.fill(now);
      });
      return true;
    },
  };
  const Sim = {
      mark: () => 1,
      step(s, dt) {
        s.t += dt;
      },
      apply(s, i, c) {
        s.got.push(now - c[1]);
      },
    },
    AI = { step() {}, LEVELS: { normal: 1 } },
    Relay = { find: async () => ({ connected: () => true, join: async () => G }) };
  pretendBrowser({ now: () => now, setTimeout: (f, ms) => at(now + ms, f), setInterval: every });
  const Net = await freshNet(path.resolve(file));
  Object.assign(Net.parts, { Sim, AI, Relay });
  const s = { t: 0, over: null, got: [], ev: [], players: [{ ai: false }, { ai: false }] },
    run = async (until) => {
      while (jobs.length && jobs[0][0] <= until) {
        const [t, f] = jobs.shift();
        now = t;
        f();
        await null;
        await null;
        await null;
      }
      now = until;
    };
  let begun = false;
  Net.cb.start = () => {
    begun = true;
  };
  Net.open();
  await run(50);
  Net.join('abcd', { name: 'Me', color: 0 });
  await run(1000);
  if (Net.phase !== 'lobby') throw new Error('not in the room: ' + Net.phase);
  war = new War({ w: go.seats.map((x) => x[0]).join('') + '000001', go, seats: ['me', 'you'] }, 'you', now);
  every(() => {
    for (const m of war.due(now) || []) if (on) tell(m);
  }, 5);
  tell({ war: { w: war.w, by: 'you', go } });
  while (!begun) await run(now + 10);
  let sent = 0,
    seen = 0,
    still = 0,
    stall = 0,
    stops = 0,
    back = 0,
    behind = 0,
    n = 0,
    prev = now;
  const from = now;
  for (let i = 1; now < from + secs * 1000; i++) {
    // sixty frames a second, a little uneven
    await run(from + (i * 1000) / 60 + rnd() * 2);
    if (i % 97 === 0 && ++sent) Net.send(['go', now]);
    const dt = (now - prev) / 1000,
      lerp = Net.drive(s, dt, () => {}),
      shown = s.t - (1 - lerp) / 30,
      by = shown - seen;
    prev = now;
    seen = shown;
    if (i < 180) continue;
    if (by < -1e-6) back++;
    if (by < dt * 0.3) {
      still += dt;
      if (still > 0.1 && still - dt <= 0.1) stops++;
    } else {
      stall += still > 0.1 ? still : 0;
      still = 0;
    }
    behind += war.turn / 10 - shown;
    n++;
  }
  const lag = s.got.slice(2).sort((a, b) => a - b);
  return {
    stops: (stops / secs) * 60,
    still: (stall / secs) * 1000,
    back,
    behind: (behind / n) * 1000,
    lag: lag[lag.length >> 1],
    lost: sent - s.got.length,
  };
}
(async () => {
  for (const line in LINES)
    for (const file of [path.join(root, 'src/net.ts'), ...process.argv.slice(2)]) {
      const r = await ride(line, 600, file),
        mine = file.startsWith(root + path.sep);
      const text = `on a ${line} line the war stops ${r.stops.toFixed(1)} times a minute (${r.still.toFixed(1)} ms a second), jumps back ${r.back} times, and an order takes ${r.lag.toFixed(0)} ms`;
      if (mine)
        ok(
          text,
          r.back === 0 &&
            r.lost < 3 &&
            r.stops <= { wifi: 0.1, mobile: 1, poor: 3 }[line] &&
            r.lag < { wifi: 400, mobile: 600, poor: 900 }[line],
        );
      else console.log('    ', 'theirs:', text);
    }
})().catch((e) => ok(e.stack, false));
