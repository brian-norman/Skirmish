// Which tests a change calls for, by the files that differ. test-changed.ts asks, and runs them.

/** Whatever goes into the game as it ships, or decides how it is built and opened. */
const SHIPPED =
  /^(src\/|public\/|worker\/|index\.html$|tools\/build\.ts$|(vite|playwright)\.config\.ts$|wrangler\.jsonc$|package(-lock)?\.json$)/;

/** One run of a test runner. */
export interface TestRun {
  command: 'vitest' | 'playwright';
  args: string[];
}

/** The runs that check what differs since the commit `start`. Each runner tells by itself which tests import a file that changed. */
export function testRuns(changed: string[], start: string): TestRun[] {
  const inNode: TestRun = { command: 'vitest', args: ['run', '--changed', start, '--passWithNoTests'] };
  // The page tests and those of the server import no game, but use the one that was built. So what is in that calls for all of them.
  if (changed.some((file) => SHIPPED.test(file))) {
    return [
      inNode,
      { command: 'vitest', args: ['run', '--project', 'server'] },
      { command: 'playwright', args: ['test'] },
    ];
  }
  return [
    inNode,
    { command: 'playwright', args: ['test', '--pass-with-no-tests', `--only-changed=${start}`] },
  ];
}
