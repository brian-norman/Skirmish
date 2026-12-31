// The orchestra of the page (src/music/player.ts): what browsers demand before there is sound, turning it off, and pages nobody looks at.
import { afterEach, describe, expect, test, vi } from 'vitest';
import { freshMusic, pretendPage } from './pretend-page.ts';
import { startedIn } from './recorded-sound.ts';

afterEach(() => void vi.unstubAllGlobals());

describe('the first tap', () => {
  test('there is nothing before it', async () => {
    const { contexts, pass } = pretendPage();
    const Music = await freshMusic();

    Music.touch('button');
    Music.accent('begin');
    pass(1);

    expect(contexts).toHaveLength(0);
    expect(Music.state).toBe('none');
    expect(Music.counts).toEqual({});
  });

  test('starts the music, a little ahead of the clock', async () => {
    const { contexts, pass } = pretendPage();
    const Music = await freshMusic();

    Music.wake();
    pass(10);

    expect(Music.state).toBe('running');
    expect(Music.steps).toBeGreaterThan(50);
    expect(startedIn(contexts[0].entries).length).toBeGreaterThan(50);
  });

  test('makes the only context there will be', async () => {
    const { contexts } = pretendPage();
    const Music = await freshMusic();

    Music.wake();
    Music.wake();

    expect(contexts).toHaveLength(1);
  });

  test('tells an iPhone to play even when it is on silent', async () => {
    const { audioSession } = pretendPage();
    const Music = await freshMusic();

    Music.wake();

    expect(audioSession.type).toBe('playback');
  });

  test('does no harm in a browser without audio', async () => {
    pretendPage({ isDeaf: true });
    const Music = await freshMusic();

    Music.wake();

    expect(Music.state).toBe('none');
  });
});

describe('a context that sleeps', () => {
  test('is woken by a tap', async () => {
    const { contexts } = pretendPage({ state: 'suspended' });
    const Music = await freshMusic();

    Music.wake();

    expect(contexts[0].entries).toContainEqual(['resume', 'context']);
    expect(Music.state).toBe('running');
  });

  test.each(['reject', 'throw'] as const)('that will not wake (%s) is tried again', async (onResume) => {
    const { contexts, pass } = pretendPage({ state: 'suspended', onResume });
    const Music = await freshMusic();

    Music.wake();
    pass(1);
    const stepsAsleep = Music.steps;
    contexts[0].onResume = 'run';
    Music.wake();
    pass(1);

    expect(stepsAsleep).toBe(0);
    expect(Music.steps).toBeGreaterThan(0);
  });

  test('plays no touch, but keeps an accent for later', async () => {
    pretendPage({ state: 'suspended', onResume: 'reject' });
    const Music = await freshMusic();
    Music.wake();

    Music.touch('button');
    Music.accent('begin');

    expect(Music.counts).toEqual({ begin: 1 });
  });
});

describe('without sound', () => {
  test('nothing starts, and nothing is counted', async () => {
    const { contexts, pass, audioSession } = pretendPage();
    const Music = await freshMusic();
    Music.wake();
    pass(1);

    Music.set(false);
    const from = contexts[0].entries.length;
    Music.touch('button');
    Music.accent('begin');
    Music.wake();
    pass(1);

    expect(startedIn(contexts[0].entries.slice(from))).toEqual([]);
    expect(Music.state).toBe('suspended');
    expect(Music.counts).toEqual({});
    expect(audioSession.type).toBe('auto');
  });

  test('no context is made', async () => {
    const { contexts } = pretendPage();
    const Music = await freshMusic();

    Music.set(false);
    Music.wake();

    expect(contexts).toHaveLength(0);
  });

  test('turning it on again is enough to go on', async () => {
    const { pass } = pretendPage();
    const Music = await freshMusic();
    Music.wake();
    Music.set(false);

    Music.set(true);
    pass(1);

    expect(Music.steps).toBeGreaterThan(0);
  });
});

describe('a page nobody looks at', () => {
  test('is silent until they come back', async () => {
    const { show } = pretendPage();
    const Music = await freshMusic();
    Music.wake();

    show(false);
    const away = Music.state;
    show(true);

    expect(away).toBe('suspended');
    expect(Music.state).toBe('running');
  });

  test('does not make its first sound by coming back', async () => {
    const { contexts, show } = pretendPage();
    await freshMusic();

    show(false);
    show(true);

    expect(contexts).toHaveLength(0);
  });

  test('stays silent when sound was turned off meanwhile', async () => {
    const { show } = pretendPage();
    const Music = await freshMusic();
    Music.wake();

    show(false);
    Music.set(false);
    show(true);

    expect(Music.state).toBe('suspended');
  });
});

test('after a long pause of the page the music goes on from now, and does not hurry after what it missed', async () => {
  const { contexts, pass } = pretendPage();
  const Music = await freshMusic();
  Music.wake();
  pass(1);
  const before = Music.steps;

  contexts[0].advance(60);
  pass(0.04);

  expect(Music.steps - before).toBeLessThan(4);
});
