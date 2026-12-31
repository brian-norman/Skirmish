import { defineConfig } from 'vitest/config';

// Everything that runs in Node. The pages have playwright.config.ts.
export default defineConfig({
  test: {
    // Whole wars take their time, and more of it when the computer is busy. Nothing there waits for a clock, so a slow test is no wrong one.
    testTimeout: 30 * 60e3,
    hookTimeout: 30 * 60e3,
    // A test that checks nothing says nothing.
    expect: { requireAssertions: true },
    projects: [
      {
        extends: true,
        // One part of the game at a time, and staged fights and maps, across all cores.
        test: { name: 'unit', include: ['test/unit/**/*.test.ts'], sequence: { groupOrder: 0 } },
      },
      {
        extends: true,
        // Whole wars and world snapshots: each file spreads its work across every core via farm.ts, so one file runs at a time.
        test: {
          name: 'wars',
          include: ['test/wars/*.test.ts'],
          fileParallelism: false,
          sequence: { groupOrder: 1 },
        },
      },
      {
        extends: true,
        // The real Worker, whose turns are timed. So it starts when the wars are over.
        test: { name: 'server', include: ['test/server/*.test.ts'], sequence: { groupOrder: 2 } },
      },
    ],
    coverage: {
      provider: 'v8',
      include: ['src/**/*.ts', 'worker/**/*.ts'],
      reporter: ['text', 'html'],
      reportsDirectory: 'coverage',
    },
  },
});
