// Makes time pass faster on a page, so that a test need not sit through a war. Everything on the page agrees on it: the game, its timers and its animations.
// Time moves on frame by frame, so on a busy computer the page runs slower but never skips anything, and a test that waits a second waits for a second of the page's own.
// While a finger or a button is down it stands still, except while the test waits, and then it passes at its real pace. How long a press takes tells a tap or a drag from a hold, so only the test may decide it, not how busy the computer is.
// warp(context) before it opens a page, or warp(page) before goto. From then on page.waitForTimeout counts the page's time. A limit given to waitForFunction is still real time.
const MOST = 90; // ms in one frame. main.ts counts no more than 100
function clock([speed, MOST]) {
  const real = performance.now.bind(performance);
  const frame = requestAnimationFrame.bind(self);
  const later = setTimeout.bind(self);
  const forget = clearTimeout.bind(self);
  const stop = clearInterval.bind(self);
  const timers = new Map();
  const waits = [];
  let t = real();
  let at = t;
  let id = 1e9;
  let held = false;
  let calls = new Map();
  const now = () => (held && !waits.length ? t : t + Math.min(real() - at, MOST));
  const settle = () => {
    t = now();
    at = real();
  };
  const add = (f, ms, v, every) => {
    timers.set(++id, { f, v, due: now() + ms, every });
    return id;
  };
  performance.now = now;
  self.requestAnimationFrame = (f) => {
    calls.set(++id, f);
    return id;
  };
  self.cancelAnimationFrame = (i) => {
    calls.delete(i);
  };
  self.setTimeout = (f, ms = 0, ...v) => (ms > 4 ? add(f, ms, v, 0) : later(f, ms, ...v));
  self.setInterval = (f, ms = 0, ...v) => add(f, Math.max(4, ms), v, Math.max(4, ms));
  self.clearTimeout = self.clearInterval = (i) => {
    if (!timers.delete(i)) {
      forget(i);
      stop(i);
    }
  };
  const safe = (f, ...v) => {
    try {
      f(...v);
    } catch (e) {
      later(() => {
        throw e;
      });
    }
  }; // as the browser would: reported, and nothing else stops
  for (const [k, v] of [
    ['pointerdown', true],
    ['pointerup', false],
    ['pointercancel', false],
  ]) {
    addEventListener(
      k,
      () => {
        settle();
        held = v;
      },
      true,
    );
  }
  const tick = () => {
    const r = real();
    t = held ? now() : Math.max(now(), t + Math.min((r - at) * speed, MOST));
    at = r;
    for (const [i, q] of [...timers].filter(([, q]) => q.due <= t).sort((a, b) => a[1].due - b[1].due)) {
      if (!timers.has(i)) continue;
      if (q.every) q.due = Math.max(q.due + q.every, t);
      else timers.delete(i);
      safe(q.f, ...q.v);
    }
    const all = calls;
    calls = new Map();
    for (const [i, f] of all) {
      all.delete(i);
      safe(f, t);
    }
    for (let i = waits.length - 1; i >= 0; i--) if (waits[i].due <= t) waits.splice(i, 1)[0].done();
    frame(tick);
  };
  self.__wait = (ms) =>
    new Promise((done) => {
      settle();
      waits.push({ due: t + ms, done });
    });
  frame(tick);
}
async function hurry(p, speed) {
  const cdp = await p.context().newCDPSession(p);
  await cdp.send('Animation.enable');
  await cdp.send('Animation.setPlaybackRate', { playbackRate: speed });
  p.waitForTimeout = (ms) => p.evaluate((ms) => __wait(ms), ms);
}
export default async (to, speed = 5) => {
  await to.addInitScript(clock, [speed, MOST]);
  if (!to.newPage) return hurry(to, speed);
  const open = to.newPage.bind(to);
  to.newPage = async () => {
    const p = await open();
    await hurry(p, speed);
    return p;
  };
};
