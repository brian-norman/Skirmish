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

describe('what goes into the game calls for every page and the server', () => {
  test.each([
    'src/sim.ts',
    'src/render/ground/sky.ts',
    'public/icon.svg',
    'worker/relay.ts',
    'index.html',
    'tools/build.ts',
    'vite.config.ts',
    'playwright.config.ts',
    'wrangler.jsonc',
    'package.json',
    'package-lock.json',
  ])('%s', (file) => {
    expect(linesFor('README.md', file)).toEqual([IN_NODE, SERVER, ALL_PAGES]);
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
