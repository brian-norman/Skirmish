---
paths:
  - "worker/build.js"
  - "wrangler.jsonc"
  - "public/index.html"
  - "test/mixed.js"
---

# Build and deploy

Every push to `main` goes live through Cloudflare Workers Builds; other branches get a preview.

- **Why there is a copy:** while an update spreads, a browser can be handed old and new files together. So `worker/build.js` puts `public/` in `dist/` (not in git) with one hash of it all in `index.html` and in the last line of each script. The page reloads itself if they disagree.
- **Nothing to do after a change:** Wrangler runs it before every deploy, preview and `wrangler dev` (`build` in `wrangler.jsonc`).
- **Keep `const mine = ''` in `index.html`**, or the build fails.
- **`wrangler.jsonc` needs its own bindings under `previews`**, or branch builds fail. `STATS` is left out there on purpose, so test games are not counted.
