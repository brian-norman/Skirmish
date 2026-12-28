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

## Hosting your own copy

One Cloudflare Worker serves the game and runs the rooms, within the Workers Free plan.

1. In the Cloudflare dashboard open **Workers & Pages**, choose **Create application**, then **GitHub**, and pick the repository.
2. Keep the project name `skirmish` (it must match `name` in `wrangler.jsonc`), leave the build command empty and the deploy command as `npx wrangler deploy`.
3. Give the statistics a database of your own, or turn them off: see [stats](stats.md).
4. **Save and Deploy**. The game is then at `https://skirmish.<your subdomain>.workers.dev`.

**What free covers:** 100,000 room requests a day, where 20 messages count as one, and 13,000 GB-seconds of room time. A war with four people was measured at about 38 messages a second, so that is roughly 14 hours of four-player war a day. Past the limit, rooms stop until midnight UTC and nothing is charged. Solo play is not counted.
