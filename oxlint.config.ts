// What npm run lint checks, in every file of ours. How the code is laid out is up to Prettier.
// oxlint, because it reads TypeScript by itself: ESLint does so through the TypeScript package, and cannot use version 7.
// None of these rules needs types.
import { defineConfig } from 'oxlint';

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

export default defineConfig({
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
    // A name says what it holds. Those of one letter that everyone knows: an index, a count, a pair to compare, a place, and `s`, the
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
      files: ['worker/**'],
      env: { serviceworker: true },
      globals: { WebSocketPair: 'readonly', WebSocketRequestResponsePair: 'readonly' },
    },
    { files: ['tools/**', '*.config.ts'], env: { node: true } },
    {
      // Node scripts, with pieces that run inside the page, where debug.ts has put the game within reach.
      files: ['test/**', '.claude/**'],
      env: { node: true, browser: true },
      globals: Object.fromEntries(DEBUG_NAMES.map((name) => [name, 'readonly'])),
      // A script is a list of checks from top to bottom, and is easier to follow in one piece.
      rules: { 'max-lines': 'off', 'max-lines-per-function': 'off' },
    },
  ],
});
