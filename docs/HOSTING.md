# Hosting

One Cloudflare Worker serves the game and runs the rooms. It fits the Workers Free plan.

## Putting it online

1. In the Cloudflare dashboard open **Workers & Pages**, choose **Create application**, then **GitHub**, and pick this repository.
2. Keep the project name `skirmish` (it must match `name` in `wrangler.jsonc`), leave the build command empty (`wrangler.jsonc` has its own) and the deploy command as `npx wrangler deploy`.
3. In `wrangler.jsonc`, give the statistics a database of your own or remove them: see [below](#counting-players-and-wars).
4. **Save and Deploy**. The game is then at `https://skirmish.<your subdomain>.workers.dev`, and every push to `main` updates it.

Friends open that address and type the 4-letter code, or use the host's **Copy link**. No accounts.

What goes online is a copy: `worker/build.js` puts `public/` in `dist/` and marks every script with one build code. A browser handed a mix of old and new files while an update spreads notices, and loads the page again. Wrangler does this by itself.

## What free covers

- 100,000 room requests a day, where 20 messages count as one, and 13,000 GB-seconds of room time.
- A war with four people sends about 38 messages a second, as measured here. That makes roughly 14 hours of four-player war a day across all rooms, or 8 hours with eight people.
- Past the limit, rooms stop working until midnight UTC. On the free plan nothing is charged.
- Solo play keeps working, because plain files are not counted.

## Rooms

- Someone who loses touch keeps trying to reconnect, and whoever closed the page finds *Rejoin room* in the menu for six hours.
- The leader then sends them the whole war (up to about 70 KB, as some 20 messages) and they take their colour back from the computer. If nobody is left in the room, their browser's own copy of the war goes on.
- The relay stores nothing. It limits each connection's message size and rate, each address to about 40 new connections a minute, and each room to 12 connections, and it only accepts pages from its own address.

## Counting players and wars

The game can keep anonymous numbers in a D1 database, which the free plan includes. For your own copy, use your own database, or remove the `d1_databases` line from `wrangler.jsonc` to turn this off:

1. In the Cloudflare dashboard open **Storage & databases**, then **D1**, and create a database called `skirmish-stats`. Copy its ID.
2. In `wrangler.jsonc`, put the ID in the `d1_databases` line and push. The table makes itself when the first report arrives, and an older table gets new columns the same way.
3. To see the numbers, paste a question from `worker/queries.sql` into the database's **Console**: players a day, win rates, campaign missions, wars given up and where, how often people play again.

### What is kept

For each person in each war:

- a random number standing for their browser, and one for the war
- the kind of war: the first war, solo, campaign, online or online in teams
- how many people and rivals, the difficulty and the mission
- when it started and ended
- the result: won, lost or conceded, with your team if you had one, days, duels won, captures

And how the war went, so that real wars can be judged like simulated ones ([test/METRICS.md](../test/METRICS.md)):

- the kind of map
- how long it ran, how long you played it, and how long nothing happened to you
- which morning cards you took and left
- how many rivals were left
- everyone's number of troops and buildings at each dawn (not in teams)

An unfinished war is reported when you look away from the page, at most once a day of the war, so it shows how far people get.

**No names, addresses or room codes are kept.** The practice map, branch previews, local copies and browsers driven by scripts are not counted. Anyone can send made-up reports, so take the numbers as a guide.
