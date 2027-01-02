---
paths:
  - "worker/build.js"
  - "wrangler.jsonc"
  - "test/mixed.js"
  - "itch/**"
  - "test/itch.js"
---

# Build and deploy

The comments in `worker/build.js` and `wrangler.jsonc` say how the build works and why there is a copy. The build fails without `const mine = ''` in `index.html`, and branch builds fail without bindings of their own under `previews`.

## itch.io

`node itch/pack.js` makes `skirmish-itch.zip` to upload. Its page frames the live game, so a push to `main` updates itch.io too, and everyone in a room has the same version. Upload again only when `itch/index.html` changes, or to refresh the copy it opens when the live game is out of reach.

- The page stays in front until the game says that it has started (the last lines of `main.js`), so a live game that does not say so is taken for lost. Change that message on the live site before uploading a page that waits for another.
- Nothing from another site may hold up the first picture of the game: an ordinary stylesheet that never arrives leaves the frame empty.
- The live site must stay allowed in a frame: no `X-Frame-Options`, and no `frame-ancestors` without itch.io's addresses.
- Inside the frame an iPhone ignores the wish to play while on silent (see [sound](sound.md)), the clipboard may be refused, and links must open in a new tab.
- Another address for the live game has to change in `itch/index.html`, in the tags at the top of `public/index.html` and in `test/itch.js`.

## Hosting your own copy

One Cloudflare Worker serves the game and runs the rooms, within the Workers Free plan.

1. **Statistics:** to leave them out, remove the `d1_databases` line from `wrangler.jsonc`. Otherwise create a database called `skirmish-stats` in the Cloudflare dashboard, under **Storage & databases**, then **D1**, and put its ID in that line. The table makes itself when the first report arrives.
2. In the dashboard open **Workers & Pages**, choose **Create application**, then **GitHub**, and pick the repository.
3. Keep the project name `skirmish` (it must match `name` in `wrangler.jsonc`), leave the build command empty and the deploy command as `npx wrangler deploy`.
4. **Save and Deploy**. The game is then at `https://skirmish.<your subdomain>.workers.dev`.

**What free covers:** 100,000 room requests a day, where 20 messages count as one, and 13,000 GB-seconds of room time. A room with a war in it runs all the time, which uses 0.128 GB-seconds a second, so that is roughly 28 hours of war a day. Messages are far from their limit, as a player sends little more than one a second. Past the limit, rooms stop until midnight UTC and nothing is charged. Solo play is not counted.
