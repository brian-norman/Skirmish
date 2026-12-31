// Which tests a change calls for, by the files that differ. test-changed.ts asks, and runs them.
// Vitest traces imports for test/unit and test/wars by itself (--changed). The page tests and server tests run against
// the built bundle and Worker, so this file maps each shipped area to the page and server tests it can break.

/** Whatever goes into the game as it ships, or decides how it is built and opened. */
const SHIPPED =
  /^(src\/|public\/|worker\/|index\.html$|tools\/build\.ts$|(vite|playwright)\.config\.ts$|wrangler\.jsonc$|package(-lock)?\.json$)/;

const PAGE_OR_SUPPORT = /^test\/(pages|support)\//;

const ONLINE_PAGES = ['test/pages/online/net.test.ts', 'test/pages/online/relay.test.ts'];
const RENDER_PAGES = [
  'test/pages/play.test.ts',
  'test/pages/feel.test.ts',
  'test/pages/walls.test.ts',
  'test/pages/endgame.test.ts',
  'test/pages/campaign.test.ts',
  'test/pages/lesson.test.ts',
];
const INTERFACE_PAGES = [
  ...RENDER_PAGES,
  'test/pages/first.test.ts',
  ...ONLINE_PAGES,
  'test/pages/online/stats.test.ts',
];

interface AreaImpact {
  pattern: RegExp;
  pages: string[];
  server?: boolean;
}

/** Per-area mappings for shipped files. Anything matching SHIPPED but none of these runs every page and server test. */
const AREAS: AreaImpact[] = [
  {
    pattern: /^src\/sim(\.ts|\/)/,
    pages: [
      'test/pages/first.test.ts',
      'test/pages/endgame.test.ts',
      'test/pages/walls.test.ts',
      'test/pages/engines.test.ts',
    ],
  },
  { pattern: /^src\/ai(\.ts|\/)/, pages: ['test/pages/first.test.ts', 'test/pages/engines.test.ts'] },
  { pattern: /^src\/coach(\.ts|\/)/, pages: ['test/pages/first.test.ts'] },
  { pattern: /^src\/tutorial(\.ts|\/)/, pages: ['test/pages/lesson.test.ts'] },
  {
    pattern: /^src\/campaign(\.ts|\/)/,
    pages: ['test/pages/campaign.test.ts', 'test/pages/engines.test.ts'],
  },
  { pattern: /^src\/faces(\.ts|\/)/, pages: ['test/pages/campaign.test.ts'] },
  { pattern: /^src\/guide(\.ts|\/)/, pages: ['test/pages/play.test.ts'] },
  { pattern: /^src\/(music|songs)(\.ts|\/)/, pages: ['test/pages/music.test.ts'] },
  { pattern: /^src\/render(\.ts|\/)/, pages: RENDER_PAGES },
  { pattern: /^src\/(net(\.ts|\/)|relay-client\.ts$)/, pages: ONLINE_PAGES },
  {
    pattern: /^src\/protocol\.ts$/,
    pages: [...ONLINE_PAGES, 'test/pages/online/stats.test.ts'],
    server: true,
  },
  {
    pattern: /^(src\/stats(\.ts|\/)|worker\/(stat[^/]*\.ts|queries\.sql)$)/,
    pages: ['test/pages/online/stats.test.ts'],
  },
  {
    pattern: /^worker\/(relay|room|war|checks|claims|messages|rate-limit|requests|types)\.ts$/,
    pages: ONLINE_PAGES,
    server: true,
  },
  { pattern: /^src\/(main(\.ts|\/)|style\.css$|seen\.ts$|marks\.ts$)/, pages: INTERFACE_PAGES },
  { pattern: /^public\//, pages: ['test/pages/mixed.test.ts'] },
  {
    pattern: /^wrangler\.jsonc$/,
    pages: ['test/pages/online/relay.test.ts', 'test/pages/online/stats.test.ts', 'test/pages/mixed.test.ts'],
    server: true,
  },
];

/** One run of a test runner. */
export interface TestRun {
  command: 'vitest' | 'playwright';
  args: string[];
}

/** Collects which page and server tests the changed shipped files require. */
function shippedImpact(files: string[]) {
  const pages = new Set<string>();
  let needsAllPages = false;
  let needsServer = false;

  for (const file of files) {
    if (!SHIPPED.test(file)) continue;
    const hit = AREAS.find(({ pattern }) => pattern.test(file));
    if (!hit) {
      needsAllPages = true;
      needsServer = true;
      continue;
    }
    for (const page of hit.pages) pages.add(page);
    if (hit.server) needsServer = true;
  }
  return { pages: [...pages], needsAllPages, needsServer };
}

/** The runs that check what differs since the commit `start`. Each runner tells by itself which tests import a file that changed. */
export function testRuns(changed: string[], start: string): TestRun[] {
  const runs: TestRun[] = [{ command: 'vitest', args: ['run', '--changed', start, '--passWithNoTests'] }];
  const { pages, needsAllPages, needsServer } = shippedImpact(changed);
  const changedPageCode = changed.some((file) => PAGE_OR_SUPPORT.test(file));

  if (needsServer) runs.push({ command: 'vitest', args: ['run', '--project', 'server'] });
  if (needsAllPages) {
    runs.push({ command: 'playwright', args: ['test'] });
    return runs;
  }
  if (pages.length) runs.push({ command: 'playwright', args: ['test', ...pages] });
  if (!pages.length || changedPageCode) {
    runs.push({ command: 'playwright', args: ['test', '--pass-with-no-tests', `--only-changed=${start}`] });
  }
  return runs;
}
