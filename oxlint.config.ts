// What npm run lint checks, in every file of ours. How the code is laid out is up to Prettier.
// oxlint, because it reads TypeScript by itself: ESLint does so through the TypeScript package, and cannot use version 7.
// None of these rules needs types.
import { defineConfig } from 'oxlint';

// ---- repeatable ------------------------------------------------------------
// Online, every player runs the same simulation, and all must agree to the last bit: see "Never break these" in CLAUDE.md.
// So must the campaign and the first war. They are played alone, but the tests replay them on other machines (golden.js, engines.js, first.js).
// The practice map (tutorial.ts) is left out: it is laid out once, by itself, and nothing compares it.
const REPEATABLE = [
  'src/sim.ts',
  'src/sim/**',
  'src/ai.ts',
  'src/ai/**',
  'src/campaign.ts',
  'src/campaign/**',
  'src/coach.ts',
];

// The parts of Math whose last digits the language leaves to the browser, and what to use instead.
const INEXACT = {
  random: 'Use `Sim.rnd(s)`, which every player draws alike.',
  sin: 'Use `Sim.sin`.',
  cos: 'Use `Sim.cos`.',
  tan: 'Use `Sim.sin(a) / Sim.cos(a)`.',
  atan: 'Use `Sim.atan2(y, x)`.',
  atan2: 'Use `Sim.atan2(y, x)`.',
  hypot: 'Use `Math.sqrt(x * x + y * y)`, which is exact.',
  pow: 'Multiply instead: `x * x`.',
};
const NO_SUBSTITUTE = [
  ...['asin', 'acos', 'sinh', 'cosh', 'tanh', 'asinh', 'acosh', 'atanh'],
  ...['exp', 'expm1', 'log', 'log1p', 'log2', 'log10', 'cbrt'],
];
const inexactMath = [
  ...Object.entries(INEXACT).map(([property, message]) => ({ object: 'Math', property, message })),
  ...NO_SUBSTITUTE.map((property) => ({
    object: 'Math',
    property,
    message:
      'Browsers disagree about its last digits. Work it out with + - * / and `Math.sqrt`, as `Sim.sin` does.',
  })),
];

const CLOCK = 'Players have different clocks. Use `s.t`, the time in the war.';
const LATER = 'Everything happens in a step. Keep the moment in the state, and compare it with `s.t`.';
const outsideWorld = [
  { name: 'Date', message: CLOCK },
  { name: 'performance', message: CLOCK },
  ...['setTimeout', 'setInterval', 'requestAnimationFrame'].map((name) => ({ name, message: LATER })),
  { name: 'crypto', message: INEXACT.random },
  // They lead to all of the above by another way.
  ...['globalThis', 'window', 'self'].map((name) => ({
    name,
    message: 'The simulation is only its state and the steps on it. It must not reach for the page.',
  })),
];

// ---- the game's own globals ------------------------------------------------
// debug.ts puts these on globalThis for the tests and the console. Game code imports what it needs. The bare names are caught by
// no-undef, and these are the other ways to them.
const DEBUG_NAMES = [
  ...[
    'AI',
    'Campaign',
    'Coach',
    'Faces',
    'Guide',
    'Lesson',
    'Music',
    'Net',
    'Relay',
    'Render',
    'Sim',
    'Songs',
    'Stats',
  ],
  '__game',
];
const debugGlobals = ['globalThis', 'window', 'self'].flatMap((object) =>
  DEBUG_NAMES.map((property) => ({
    object,
    property,
    message: 'Only for the tests and the console (debug.ts). Import the module instead.',
  })),
);

// What some page tests keep on the page for themselves, set with `self.name = …` and then read by its bare name.
const SET_BY_TESTS = {
  'test/feel.js': ['buzzes', 'locks', 'pasts', 'copies'],
  'test/music.js': ['measure'],
  'test/net.js': ['__cut', '__fingers', '__log', '__said', '__stop', '__was', '__wire'],
  'test/relay.js': ['__copied'],
  'test/stats.js': ['__fall'],
  'test/walls.js': ['C'],
  'test/warp.js': ['__wait'],
};

const globals = (names: string[], access: 'readonly' | 'writable') =>
  Object.fromEntries(names.map((name) => [name, access]));

// ---- still to be cleaned up ------------------------------------------------
// The rules that older files break, each off for exactly those files. A file that has been cleaned up leaves its list, and nothing is ever
// added: a new file keeps every rule. To see what is left of one, take it out and run npm run lint.
const NOT_YET = {
  'typescript/ban-ts-comment': [
    'src/ai.ts',
    'src/campaign.ts',
    'src/coach.ts',
    'src/faces.ts',
    'src/guide.ts',
    'src/main.ts',
    'src/music.ts',
    'src/net.ts',
    'src/relay-client.ts',
    'src/render.ts',
    'src/songs.ts',
    'src/stats.ts',
    'src/tutorial.ts',
    'worker/relay.ts',
    'worker/stats.ts',
    'worker/war.ts',
  ],
  'max-lines': [
    'src/ai.ts',
    'src/campaign.ts',
    'src/coach.ts',
    'src/main.ts',
    'src/music.ts',
    'src/net.ts',
    'src/render.ts',
    'src/sim.ts',
    'src/tutorial.ts',
  ],
  'max-lines-per-function': [
    'src/ai.ts',
    'src/campaign.ts',
    'src/main.ts',
    'src/music.ts',
    'src/render.ts',
    'src/sim.ts',
  ],
  'no-nested-ternary': [
    'src/ai.ts',
    'src/campaign.ts',
    'src/coach.ts',
    'src/faces.ts',
    'src/main.ts',
    'src/music.ts',
    'src/net.ts',
    'src/relay-client.ts',
    'src/render.ts',
    'src/sim.ts',
    'src/songs.ts',
    'src/stats.ts',
    'src/tutorial.ts',
    'test/brains.js',
    'test/cast.js',
    'test/fights.js',
    'test/frames.js',
    'test/lab.js',
    'test/metrics.js',
    'test/missions.js',
    'test/music.js',
    'test/strategies.js',
    'test/tune.js',
  ],
  'no-sequences': ['.claude/skills/run-skirmish/driver.js', 'test/exact.js', 'test/fights.js'],
  'no-unused-expressions': [
    'src/campaign.ts',
    'src/main.ts',
    'src/music.ts',
    'src/net.ts',
    'src/relay-client.ts',
    'src/render.ts',
    'src/sim.ts',
    'test/feel.js',
    'test/fights.js',
    'test/music.js',
    'test/play.js',
  ],
  'no-unused-vars': ['src/music.ts', 'test/missions.js'],
  'no-useless-assignment': ['test/missions.js'],
  'no-shadow': [
    '.claude/skills/run-skirmish/driver.js',
    'src/ai.ts',
    'src/campaign.ts',
    'src/coach.ts',
    'src/faces.ts',
    'src/main.ts',
    'src/music.ts',
    'src/net.ts',
    'src/render.ts',
    'src/sim.ts',
    'src/stats.ts',
    'src/tutorial.ts',
    'test/brains.js',
    'test/campaign.js',
    'test/cast.js',
    'test/endgame.js',
    'test/exact.js',
    'test/fair.js',
    'test/feel.js',
    'test/fights.js',
    'test/first.js',
    'test/frames.js',
    'test/golden.js',
    'test/lab.js',
    'test/lesson.js',
    'test/maps.js',
    'test/metrics.js',
    'test/missions.js',
    'test/music.js',
    'test/net.js',
    'test/page.js',
    'test/play.js',
    'test/relay.js',
    'test/stats.js',
    'test/strategies.js',
    'test/verify.js',
    'test/walls.js',
    'test/warp.js',
  ],
  'id-length': [
    '.claude/skills/run-skirmish/driver.js',
    'src/ai.ts',
    'src/campaign.ts',
    'src/coach.ts',
    'src/faces.ts',
    'src/guide.ts',
    'src/main.ts',
    'src/music.ts',
    'src/net.ts',
    'src/relay-client.ts',
    'src/render.ts',
    'src/sim.ts',
    'src/songs.ts',
    'src/stats.ts',
    'src/tutorial.ts',
    'test/balance.js',
    'test/bias.js',
    'test/brains.js',
    'test/campaign.js',
    'test/cargo.js',
    'test/cast.js',
    'test/clock.js',
    'test/endgame.js',
    'test/exact.js',
    'test/fair.js',
    'test/farm.js',
    'test/feel.js',
    'test/fights.js',
    'test/first.js',
    'test/frames.js',
    'test/idle.js',
    'test/improve.js',
    'test/lab.js',
    'test/lesson.js',
    'test/maps.js',
    'test/metrics.js',
    'test/missions.js',
    'test/music.js',
    'test/net.js',
    'test/pace.js',
    'test/page.js',
    'test/play.js',
    'test/relay.js',
    'test/room.js',
    'test/same.js',
    'test/serve.js',
    'test/speed.js',
    'test/stats.js',
    'test/strategies.js',
    'test/teams.js',
    'test/tune.js',
    'test/verify.js',
    'test/walls.js',
    'test/warp.js',
    'test/worker.js',
    'worker/relay.ts',
    'worker/stats.ts',
    'worker/war.ts',
  ],
};

export default defineConfig({
  jsPlugins: ['./tools/lint-rules.js'],
  plugins: ['eslint', 'typescript', 'oxc'],
  categories: { correctness: 'error' },
  env: { builtin: true },
  options: { reportUnusedDisableDirectives: 'error' },
  rules: {
    // ---- mistakes, besides the category above ----
    'no-undef': 'error',
    // `const { secret, ...rest } = war` is how to leave something out.
    'no-unused-vars': ['error', { ignoreRestSiblings: true }],
    'no-case-declarations': 'error',
    'no-empty': ['error', { allowEmptyCatch: true }],
    'no-fallthrough': 'error',
    'no-prototype-builtins': 'error',
    'no-redeclare': 'error',
    'no-regex-spaces': 'error',
    'no-unexpected-multiline': 'error',
    'no-useless-assignment': 'error',
    'preserve-caught-error': 'error',
    // `== null` is also true for undefined, which is what is meant wherever it is written.
    eqeqeq: ['error', 'always', { null: 'ignore' }],

    // ---- types ----
    'typescript/ban-ts-comment': 'error',
    'typescript/no-empty-object-type': 'error',
    'typescript/no-explicit-any': 'error',
    'typescript/no-namespace': 'error',
    // `!` is for what the lines around it make sure of, or a comment says. If a file needs many, its types are wrong.
    'typescript/no-non-null-assertion': 'off',
    'typescript/no-require-imports': 'error',
    'typescript/no-unsafe-function-type': 'error',

    // ---- readable: one thing at a time ----
    'one-var': ['error', 'never'],
    'no-var': 'error',
    // Names taken apart together stay together, even when only one of them changes.
    'prefer-const': ['error', { destructuring: 'all' }],
    'no-sequences': ['error', { allowInParentheses: false }],
    'no-nested-ternary': 'error',
    'no-unneeded-ternary': 'error',
    // Braces, unless the body fits on the line of its `if` or `for`. Prettier decides which do, and npm run lint:fix adds the braces.
    curly: ['error', 'multi-line'],
    'no-shadow': 'error',
    // A name says what it holds. Those of one letter that everyone knows: an index, a count, a pair to compare, a place, a time, and `s`, the
    // state of the war. Properties are free, as the state has short ones that saved wars depend on.
    'id-length': [
      'error',
      { min: 2, properties: 'never', exceptions: ['_', 'a', 'b', 'i', 'j', 'k', 'n', 's', 't', 'x', 'y'] },
    ],
    'max-lines': ['error', { max: 500, skipBlankLines: true, skipComments: true }],
    'max-lines-per-function': ['error', { max: 80, skipBlankLines: true, skipComments: true }],
  },
  overrides: [
    {
      files: ['src/**'],
      env: { browser: true },
      rules: { 'no-restricted-properties': ['error', ...debugGlobals] },
    },
    {
      files: REPEATABLE,
      rules: {
        'no-restricted-properties': ['error', ...inexactMath],
        'no-restricted-globals': ['error', ...outsideWorld],
        'skirmish/no-power': 'error',
      },
    },
    {
      files: ['worker/**'],
      env: { serviceworker: true },
      globals: { WebSocketPair: 'readonly', WebSocketRequestResponsePair: 'readonly' },
    },
    { files: ['tools/**', '*.config.ts'], env: { node: true } },
    {
      // Node scripts, with pieces that run inside the page, where debug.ts has put the game within reach.
      files: ['test/**', '.claude/**'],
      env: { node: true, browser: true },
      globals: globals(DEBUG_NAMES, 'readonly'),
      // A script is a list of checks from top to bottom, and is easier to follow in one piece.
      rules: { 'max-lines': 'off', 'max-lines-per-function': 'off' },
    },
    ...Object.entries(SET_BY_TESTS).map(([file, names]) => ({
      files: [file],
      globals: globals(names, 'writable'),
    })),
    ...Object.entries(NOT_YET).map(([rule, files]) => ({ files, rules: { [rule]: 'off' as const } })),
  ],
});
