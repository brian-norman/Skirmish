// Which tests a change calls for (tools/test-choice.ts).
import { describe, expect, test } from 'vitest';
import { testRuns } from '../../../tools/test-choice.ts';

const START = 'abc123';
const IN_NODE = `vitest run --changed ${START} --passWithNoTests`;
const SERVER = 'vitest run --project server';
const ALL_PAGES = 'playwright test';
const SOME_PAGES = `playwright test --pass-with-no-tests --only-changed=${START}`;

const linesFor = (...changed: string[]) =>
  testRuns(changed, START).map(({ command, args }) => [command, ...args].join(' '));

describe('whole-build and config changes call for every page and the server', () => {
  test.each([
    'index.html',
    'src/debug.ts',
    'tools/build.ts',
    'vite.config.ts',
    'playwright.config.ts',
    'package.json',
    'package-lock.json',
  ])('%s', (file) => {
    expect(linesFor('README.md', file)).toEqual([IN_NODE, SERVER, ALL_PAGES]);
  });
});

describe('targeted areas only run the page and server tests they can break', () => {
  test('music and songs only run music page tests', () => {
    expect(linesFor('src/music/mood.ts')).toEqual([IN_NODE, 'playwright test test/pages/music.test.ts']);
    expect(linesFor('src/songs.ts')).toEqual([IN_NODE, 'playwright test test/pages/music.test.ts']);
  });

  test('guide only runs play page tests', () => {
    expect(linesFor('src/guide/pages.ts')).toEqual([IN_NODE, 'playwright test test/pages/play.test.ts']);
  });

  test('sim runs first, endgame, walls and engines', () => {
    expect(linesFor('src/sim.ts')).toEqual([
      IN_NODE,
      'playwright test test/pages/first.test.ts test/pages/endgame.test.ts test/pages/walls.test.ts test/pages/engines.test.ts',
    ]);
  });

  test('render runs the visual solo page tests without online or music', () => {
    expect(linesFor('src/render/ground/sky.ts')).toEqual([
      IN_NODE,
      'playwright test test/pages/play.test.ts test/pages/feel.test.ts test/pages/walls.test.ts test/pages/endgame.test.ts test/pages/campaign.test.ts test/pages/lesson.test.ts',
    ]);
  });

  test('stats and worker stat queries only run stats page tests', () => {
    expect(linesFor('src/stats/tally.ts')).toEqual([
      IN_NODE,
      'playwright test test/pages/online/stats.test.ts',
    ]);
    expect(linesFor('worker/queries.sql')).toEqual([
      IN_NODE,
      'playwright test test/pages/online/stats.test.ts',
    ]);
  });

  test('worker relay runs server tests and online room/relay page tests', () => {
    expect(linesFor('worker/relay.ts')).toEqual([
      IN_NODE,
      SERVER,
      'playwright test test/pages/online/net.test.ts test/pages/online/relay.test.ts',
    ]);
  });

  test('public assets only run mixed build tests', () => {
    expect(linesFor('public/icon.svg')).toEqual([IN_NODE, 'playwright test test/pages/mixed.test.ts']);
  });

  test('wrangler.jsonc runs server, relay, stats and mixed', () => {
    expect(linesFor('wrangler.jsonc')).toEqual([
      IN_NODE,
      SERVER,
      'playwright test test/pages/online/relay.test.ts test/pages/online/stats.test.ts test/pages/mixed.test.ts',
    ]);
  });

  test('editing a shipped area and a page test runs both', () => {
    expect(linesFor('src/guide/pages.ts', 'test/pages/walls.test.ts')).toEqual([
      IN_NODE,
      'playwright test test/pages/play.test.ts',
      SOME_PAGES,
    ]);
  });
});

describe('anything else calls only for the tests that import it', () => {
  test.each([
    'README.md',
    'test/pages/play.test.ts',
    'test/unit/lab.test.ts',
    'tools/lab/lab.ts',
    'tools/build.ts.md',
    'vitest.config.ts',
    'docs/src/sim.ts',
  ])('%s', (file) => {
    expect(linesFor(file)).toEqual([IN_NODE, SOME_PAGES]);
  });

  test('and so does no change at all', () => {
    expect(linesFor()).toEqual([IN_NODE, SOME_PAGES]);
  });
});
