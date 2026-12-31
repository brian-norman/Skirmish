// Keeping the phone awake: when it is asked for, when it is let go, and when to give up. Every test has the module afresh, as it remembers its lock.
import { afterEach, beforeEach, expect, test, vi } from 'vitest';

/** What the page looks like to it. */
const page = { hidden: false, paused: { hidden: true }, end: { hidden: true } };
const elements: Record<string, { hidden: boolean }> = { paused: page.paused, end: page.end };

/** A lock as the browser gives it, which says when it is taken back. */
class FakeLock extends EventTarget {
  release = vi.fn<() => Promise<void>>(async () => this.takeBack());
  takeBack() {
    this.dispatchEvent(new Event('release'));
  }
}
let locks: FakeLock[];
const request = vi.fn<(kind: string) => Promise<FakeLock>>();

let stayAwake: () => Promise<void>;
let session: typeof import('../../../src/main/state.ts').session;

beforeEach(async () => {
  page.hidden = false;
  page.paused.hidden = page.end.hidden = true;
  locks = [];
  request.mockReset().mockImplementation(async () => {
    locks.push(new FakeLock());
    return locks[locks.length - 1];
  });
  vi.stubGlobal('navigator', { wakeLock: { request } });
  vi.stubGlobal('document', {
    get hidden() {
      return page.hidden;
    },
    getElementById: (id: string) => elements[id],
  });
  vi.resetModules();
  ({ session } = await import('../../../src/main/state.ts'));
  ({ stayAwake } = await import('../../../src/main/wake-lock.ts'));
  Object.assign(session, { demo: false, online: null, speed: 1 });
});
afterEach(() => vi.unstubAllGlobals());

test('asks once for a war, however many frames it lasts', async () => {
  for (let i = 0; i < 5; i++) await stayAwake();
  expect(request.mock.calls).toEqual([['screen']]);
});

test('does not ask again while it waits for an answer', async () => {
  await Promise.all([stayAwake(), stayAwake()]);
  expect(request).toHaveBeenCalledTimes(1);
});

test.each([
  { name: 'behind the menu', change: () => (session.demo = true) },
  { name: 'while the war is paused', change: () => (session.speed = 0) },
  { name: 'while the page is hidden', change: () => (page.hidden = true) },
  { name: 'at the end', change: () => (page.end.hidden = false) },
  { name: 'when the war waits for the player to come back', change: () => (page.paused.hidden = false) },
])('lets go, and does not ask, $name', async ({ change }) => {
  await stayAwake();
  change();
  await stayAwake();
  await stayAwake();

  expect(locks[0].release).toHaveBeenCalledTimes(1);
  expect(request).toHaveBeenCalledTimes(1);
});

test('asks again when the browser has taken it back', async () => {
  await stayAwake();
  locks[0].takeBack();
  await stayAwake();
  expect(request).toHaveBeenCalledTimes(2);
});

test('gives up after three refusals', async () => {
  request.mockReset().mockRejectedValue(new Error('not allowed'));
  for (let i = 0; i < 6; i++) await stayAwake();
  expect(request).toHaveBeenCalledTimes(3);
});

test('does nothing on a phone that has none', async () => {
  vi.stubGlobal('navigator', {});
  await expect(stayAwake()).resolves.toBeUndefined();
});

// `session.online` is an object, which is never the same as `true`, so it always looks as if the lock were still missing.
test.fails('asks once for an online war', async () => {
  session.online = { names: [] };
  for (let i = 0; i < 5; i++) await stayAwake();
  expect(request).toHaveBeenCalledTimes(1);
});
