import { defineConfig } from 'vite';

// How the game is made into the files that are served. tools/build.ts runs this, and puts the result in dist/.
export default defineConfig({
  // Paths that begin at the page, so that the game also works in a folder of a site.
  base: './',
  build: {
    // No newer than what the game asks of a browser by itself: raising these can shut out older phones.
    target: ['chrome111', 'firefox114', 'safari16.2'],
    // style.css uses light-dark(), which these are the first to know. An older target would have it rewritten.
    cssTarget: ['chrome123', 'firefox120', 'safari17.5'],
    // There is one script, so nothing to load ahead.
    modulePreload: false,
    reportCompressedSize: false,
    // One function around everything. Browsers run what is local to a function a little faster than what is local to a module,
    // and the simulation is long stretches of small functions.
    rolldownOptions: { output: { format: 'iife' } },
    // Without this, such a script would bring the styles itself, and the page would be bare until it has run.
    cssCodeSplit: false,
  },
});
