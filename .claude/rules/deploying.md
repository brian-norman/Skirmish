---
paths:
  - "tools/build.ts"
  - "tools/tsconfig.json"
  - "vite.config.ts"
  - "wrangler.jsonc"
  - "package.json"
  - "package-lock.json"
  - ".nvmrc"
  - ".github/**"
  - "worker/tsconfig.json"
  - "test/pages/mixed.test.ts"
---

# Build and deploy

The comments in `tools/build.ts` and `wrangler.jsonc` say how the build works. It runs by itself before every deploy, preview and `npm run dev`. Branch builds fail without bindings of their own under `previews`. GitHub only runs the tests (`.github/workflows/test.yml`), it deploys nothing.

**While an update spreads,** a browser can be handed a page whose script or stylesheet is not there. The script `freshness` in `index.html` notices and loads the page again, a few times at most. The build fails without it, and `mixed.test.ts` tests it.

**Do not raise the `target`s** in `vite.config.ts` lightly: they shut out older phones.

## Hosting your own copy

One Cloudflare Worker serves the game and runs the rooms, within the Workers Free plan.

1. **Statistics:** to leave them out, remove the `d1_databases` line from `wrangler.jsonc`. Otherwise create a database called `skirmish-stats` in the Cloudflare dashboard, under **Storage & databases**, then **D1**, and put its ID in that line. The table makes itself when the first report arrives.
2. In the dashboard open **Workers & Pages**, choose **Create application**, then **GitHub**, and pick the repository.
3. Keep the project name `skirmish` (it must match `name` in `wrangler.jsonc`), leave the build command empty and the deploy command as `npx wrangler deploy`.
4. **Save and Deploy**. The game is then at `https://skirmish.<your subdomain>.workers.dev`.

**What free covers:** 100,000 room requests a day, where 20 messages count as one, and 13,000 GB-seconds of room time. A room with a war in it runs all the time, which uses 0.128 GB-seconds a second, so that is roughly 28 hours of war a day. Messages are far from their limit, as a player sends little more than one a second. Past the limit, rooms stop until midnight UTC and nothing is charged. Solo play is not counted.
