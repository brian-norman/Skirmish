// What storage.ts does as it loads: bringing along what older versions saved, and reading the settings. Each test loads it anew, with a pretend
// `localStorage`.
import { afterEach, beforeEach, describe, expect, test, vi } from 'vitest';

/** What is in it, by key. */
let kept: Map<string, string>;

beforeEach(() => {
  kept = new Map();
  vi.resetModules();
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => kept.get(key) ?? null,
    setItem: (key: string, value: string) => void kept.set(key, value),
    removeItem: (key: string) => void kept.delete(key),
  });
});
afterEach(() => {
  vi.unstubAllGlobals();
});

const keep = (key: string, value: unknown) => kept.set(key, JSON.stringify(value));
const load = () => import('../../../src/main/storage.ts');

describe('from the time the game was called Terminus', () => {
  test('the war and the settings move to their new keys', async () => {
    keep('terminus.v1', { level: 'easy' });
    keep('terminus.prefs', { color: 3, tips: 2 });

    const { prefs, store } = await load();

    expect([...kept.keys()].sort()).toEqual(['skirmish.prefs', 'skirmish.v1']);
    expect(store.get('skirmish.v1')).toEqual({ level: 'easy' });
    expect(prefs.color).toBe(3);
  });

  test('nothing takes the place of what is newer', async () => {
    keep('terminus.prefs', { color: 3 });
    keep('skirmish.prefs', { color: 5 });

    const { prefs } = await load();

    expect(prefs.color).toBe(5);
    expect(kept.has('terminus.prefs')).toBe(false);
  });
});

describe('the settings', () => {
  test('of somebody new', async () => {
    const { prefs } = await load();

    expect(prefs).toEqual({ color: 0, rivals: 3, level: 'normal', tips: 0, sound: true, learnt: 0, wars: 0 });
    expect(kept.size, 'nothing is written').toBe(0);
  });

  test('stay as they were saved', async () => {
    const saved = {
      color: 6,
      rivals: 7,
      level: 'hard',
      tips: 99,
      sound: false,
      learnt: 2,
      wars: 5,
      seen: [],
    };
    keep('skirmish.prefs', { ...saved, name: 'Ana', form: 0.5 });

    const { prefs } = await load();

    expect(prefs).toEqual({ ...saved, name: 'Ana', form: 0.5 });
  });

  test.each([
    { sign: 'a tip that was followed', key: 'skirmish.prefs', value: { tips: 1 } },
    { sign: 'a war', key: 'skirmish.v1', value: { level: 'easy' } },
    { sign: 'a mission won', key: 'skirmish.campaign', value: {} },
  ])('count nobody as new who has left $sign', async ({ key, value }) => {
    keep(key, value);

    const { prefs } = await load();

    expect(prefs.wars).toBeGreaterThan(3);
  });
});

describe('the store', () => {
  test('gives back what it was given, and nothing once that is taken away', async () => {
    const { store } = await load();

    store.set('skirmish.campaign', { crates: { day: 4 } });
    expect(store.get('skirmish.campaign')).toEqual({ crates: { day: 4 } });

    store.set('skirmish.campaign', null);
    expect(store.get('skirmish.campaign')).toBeNull();
    expect(kept.size).toBe(0);
  });

  test('reads what is no JSON as nothing', async () => {
    kept.set('skirmish.v1', '{"s":');

    const { store } = await load();

    expect(store.get('skirmish.v1')).toBeNull();
  });

  test('goes on when the browser keeps nothing', async () => {
    const refuse = () => {
      throw new Error('not allowed');
    };
    vi.stubGlobal('localStorage', { getItem: refuse, setItem: refuse, removeItem: refuse });

    const { prefs, store } = await load();
    store.set('skirmish.campaign', {});

    expect(store.get('skirmish.campaign')).toBeNull();
    expect(prefs.color).toBe(0);
  });
});
