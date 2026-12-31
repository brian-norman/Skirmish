// Makes time pass faster on a page, so that a test need not sit through a war. Everything on the page agrees on it: the game, its
// timers and its animations. Time moves on frame by frame, so on a busy computer the page runs slower but never skips anything, and a
// test that waits a second waits for a second of the page's own.
// While a finger or a button is down it stands still, except while the test waits, and then it passes at its real pace. How long a
// press takes tells a tap or a drag from a hold, so only the test may decide it, not how busy the computer is.
// From then on page.waitForTimeout counts the page's time. A limit given to waitForFunction is still real time.
import type { BrowserContext, Page } from '@playwright/test';

const SPEED = 5;
// In one frame, in ms. src/main/loop.ts counts no more than 100.
const LONGEST_FRAME = 90;

// In the page, before anything of the game's.
function installClock({ speed, longestFrame }: { speed: number; longestFrame: number }) {
  type Callback = (...values: unknown[]) => void;
  interface Timer {
    call: Callback;
    values: unknown[];
    due: number;
    // How often it comes back, or 0 for once.
    every: number;
  }
  const realNow = performance.now.bind(performance);
  const realFrame = requestAnimationFrame.bind(self);
  const realTimeout = setTimeout.bind(self);
  const realClearTimeout = clearTimeout.bind(self);
  const realClearInterval = clearInterval.bind(self);

  const timers = new Map<number, Timer>();
  const waits: { due: number; done: () => void }[] = [];
  let frames = new Map<number, FrameRequestCallback>();
  // The page's time, and the real time at which it was that.
  let time = realNow();
  let at = time;
  // Far from the numbers the browser gives, as some short timers are still its own.
  let lastId = 1e9;
  let held = false;

  const standsStill = () => held && !waits.length;
  const now = () => (standsStill() ? time : time + Math.min(realNow() - at, longestFrame));
  const settle = () => {
    time = now();
    at = realNow();
  };
  const addTimer = (call: Callback, delay: number, values: unknown[], every: number) => {
    lastId += 1;
    timers.set(lastId, { call, values, due: now() + delay, every });
    return lastId;
  };
  const clear = (id?: number) => {
    if (id !== undefined && timers.delete(id)) return;
    realClearTimeout(id);
    realClearInterval(id);
  };
  // An error is reported as the browser would, and stops nothing else.
  const safely = (call: () => void) => {
    try {
      call();
    } catch (error) {
      realTimeout(() => {
        throw error;
      });
    }
  };

  performance.now = now;
  Object.assign(self, {
    requestAnimationFrame(callback: FrameRequestCallback) {
      lastId += 1;
      frames.set(lastId, callback);
      return lastId;
    },
    cancelAnimationFrame: (id: number) => void frames.delete(id),
    setTimeout: (call: Callback, delay = 0, ...values: unknown[]) =>
      delay > 4 ? addTimer(call, delay, values, 0) : realTimeout(call, delay, ...values),
    setInterval(call: Callback, delay = 0, ...values: unknown[]) {
      const every = Math.max(4, delay);
      return addTimer(call, every, values, every);
    },
    clearTimeout: clear,
    clearInterval: clear,
    __wait: (ms: number) =>
      new Promise<void>((done) => {
        settle();
        waits.push({ due: time + ms, done });
      }),
  });

  const holding = (down: boolean) => () => {
    settle();
    held = down;
  };
  addEventListener('pointerdown', holding(true), true);
  addEventListener('pointerup', holding(false), true);
  addEventListener('pointercancel', holding(false), true);

  const runTimers = () => {
    const due = [...timers].filter(([, timer]) => timer.due <= time);
    for (const [id, timer] of due.sort((a, b) => a[1].due - b[1].due)) {
      // One that ran before it may have cleared it.
      if (!timers.has(id)) continue;
      if (timer.every) timer.due = Math.max(timer.due + timer.every, time);
      else timers.delete(id);
      safely(() => timer.call(...timer.values));
    }
  };
  const runFrames = () => {
    const asked = frames;
    frames = new Map();
    for (const callback of asked.values()) safely(() => callback(time));
  };
  const endWaits = () => {
    for (let i = waits.length - 1; i >= 0; i--) {
      if (waits[i].due <= time) waits.splice(i, 1)[0].done();
    }
  };
  const tick = () => {
    const real = realNow();
    time = held ? now() : Math.max(now(), time + Math.min((real - at) * speed, longestFrame));
    at = real;
    runTimers();
    runFrames();
    endWaits();
    realFrame(tick);
  };
  realFrame(tick);
}

async function hurryPage(page: Page, speed: number) {
  const devtools = await page.context().newCDPSession(page);
  await devtools.send('Animation.enable');
  await devtools.send('Animation.setPlaybackRate', { playbackRate: speed });
  page.waitForTimeout = (ms) => page.evaluate((wait) => __wait(wait), ms);
}

// Before the context opens a page. For Chromium only.
export async function warp(context: BrowserContext, speed = SPEED) {
  await context.addInitScript(installClock, { speed, longestFrame: LONGEST_FRAME });
  const open = context.newPage.bind(context);
  context.newPage = async () => {
    const page = await open();
    await hurryPage(page, speed);
    return page;
  };
}
