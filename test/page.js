// What the tests of one page share: a browser with the game in it, a hand to play with, and how to say what held.
import { chromium, devices } from 'playwright';
import serve from './serve.js';
import warp from './warp.js';

const DESK = { viewport: { width: 1280, height: 800 } };
const PHONE = { ...devices['iPhone 13'], colorScheme: 'light' };
const ok = (tag, n, v) => {
  console.log(v ? 'ok  ' : 'FAIL', tag, n);
  if (!v) process.exitCode = 1;
};
let baseURL;

// Serves the game, opens a browser, and waits for everything that runs(browser) starts. A test that breaks off is a failure, and does not stop the others.
async function browse(runs, options) {
  const srv = await serve();
  const b = await chromium.launch(options);
  baseURL = `http://localhost:${srv.address().port}/`;
  for (const r of await Promise.allSettled(runs(b))) {
    if (r.status === 'rejected') {
      console.log('FAIL', r.reason.message.slice(0, 600));
      process.exitCode = 1;
    }
  }
  await b.close();
  srv.close();
}
// A page with nothing in it yet, and saves of its own: p.goto('/') opens the game. Its time runs faster (warp.js) unless told not to.
// T reports under the tag, get asks the page, and errs collects its script errors.
async function open(b, tag, opts, { fast = true } = {}) {
  const ctx = await b.newContext({ baseURL, ...opts });
  if (fast) await warp(ctx);
  const p = await ctx.newPage();
  const errs = [];
  p.on('pageerror', (e) => errs.push(e.message));
  return { ctx, p, errs, T: (n, v) => ok(tag, n, v), get: (f, x) => p.evaluate(f, x) };
}
// A mouse, or with `touch` a real finger. `touches` puts several down at once
async function hand(p, touch) {
  const cdp = touch && (await p.context().newCDPSession(p));
  const touches = (type, pts) =>
    cdp.send('Input.dispatchTouchEvent', { type, touchPoints: pts.map(([x, y], id) => ({ x, y, id })) });
  return {
    touches,
    down: (x, y) => (touch ? touches('touchStart', [[x, y]]) : p.mouse.move(x, y).then(() => p.mouse.down())),
    move: (x, y) => (touch ? touches('touchMove', [[x, y]]) : p.mouse.move(x, y)),
    up: () => (touch ? touches('touchEnd', []) : p.mouse.up()),
  };
}
// Where on the screen a place on the map is
const onScreen = (p, x, y) =>
  p.evaluate(
    ([x, y]) => {
      const c = __game.cam;
      return [(x - c.x) * c.z + innerWidth / 2, (y - c.y) * c.z + innerHeight / 2];
    },
    [x, y],
  );
// Does the card of the first war or the practice map keep to three lines?
const threeLines = (p) =>
  p.evaluate(() => {
    const q = document.querySelector('#lessonText');
    return q.getBoundingClientRect().height < 3.2 * parseFloat(getComputedStyle(q).lineHeight);
  });
// Is every button of the first screen in sight?
const inSight = (p) =>
  p.evaluate(() =>
    [...document.querySelectorAll('#home button:not([hidden])')].every(
      (b) => b.getBoundingClientRect().bottom <= innerHeight,
    ),
  );

export { DESK, PHONE, ok, browse, open, hand, onScreen, threeLines, inSight };
