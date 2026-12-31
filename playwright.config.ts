import os from 'node:os';
import { defineConfig } from '@playwright/test';

// Everything that needs a browser: test/pages. What runs in Node by itself has vitest.config.ts.
//
// A page that cannot keep up draws fewer frames, and an online war on it stutters and fails. So what matters is how much of the
// computer a test takes, and the projects are cut by that. Each has a limit of its own, and they run side by side under one for all.
const cores = os.availableParallelism();
const share = (part: number) => Math.max(1, Math.round(cores * part));

const REAL_TIME = ['feel.test.ts', 'walls.test.ts'];
const RELAY = ['online/stats.test.ts', 'online/relay.test.ts'];
const ROOMS = 'online/net.test.ts';
const ENGINES = 'engines.test.ts';
const inCI = Boolean(process.env.CI);

export default defineConfig({
  testDir: 'test/pages',
  // The logs and screenshots of every test.
  outputDir: 'test-results',
  // The game is tested as it ships, and built once for all of them.
  globalSetup: './test/support/build-once.ts',
  fullyParallel: true,
  forbidOnly: inCI,
  // Here a test that fails now and then should be noticed. There, whoever shares the machine may have been busy.
  retries: inCI ? 1 : 0,
  // Keep total workers within available cores so real-time touch tests (feel, walls) are never starved.
  workers: share(1),
  // Longer than any test takes on a busy computer. What a test waits for has shorter limits of its own.
  timeout: 5 * 60e3,
  reporter: inCI
    ? [['github'], ['list'], ['html', { open: 'never' }]]
    : [['list'], ['html', { open: 'never' }]],
  use: {
    actionTimeout: 30e3,
    navigationTimeout: 30e3,
    screenshot: 'only-on-failure',
    trace: 'on-first-retry',
  },
  // In the order in which they start, those with the longest real-time waits early.
  // In CI each project group has its own runner; locally they share one machine, so each caps its slice so solo starts early too.
  projects: [
    // How long a touch takes tells a tap from a hold, so here time runs at its real pace, and one test at a time.
    { name: 'real-time', testMatch: REAL_TIME, workers: 1 },
    // Online wars on the real Worker, and what it keeps for the statistics.
    { name: 'relay', testMatch: RELAY, workers: inCI ? share(1) : share(0.35) },
    // Online wars with the server in the test. Their pages draw few frames and wait on real clocks.
    { name: 'rooms', testMatch: ROOMS, workers: inCI ? share(1) : share(0.4) },
    // One player, whose time runs faster (warp.ts). These use all of a core that they can get.
    {
      name: 'solo',
      testIgnore: [...REAL_TIME, ...RELAY, ROOMS, ENGINES],
      workers: inCI ? share(0.75) : share(0.45),
    },
    // The same wars in every browser. One that is not installed is skipped.
    ...(['chromium', 'firefox', 'webkit'] as const).map((browserName) => ({
      name: browserName,
      testMatch: ENGINES,
      use: { browserName },
    })),
  ],
});
