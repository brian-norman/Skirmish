---
paths:
  - "public/stats.js"
  - "worker/stats.mjs"
  - "worker/queries.sql"
  - "test/stats.js"
  - "wrangler.jsonc"
---

# Statistics

They are anonymous and optional. Never send names, room codes or anything else about a person, and keep the list below true.

- **Reporting:** `counted(mode, …)` in `main.js` reports a war when it starts, and `finish` how it ended. `war` is saved with the war, so a resumed one is not counted twice.
- **During a war:** `Stats.watch` runs every frame and keeps count in `war.seen`. `away` reports how far somebody got when they leave the page, so an unfinished row says where they gave up.
- **Storing:** `worker/stats.mjs` checks each report and writes one row per person per war to D1 (binding `STATS`, left out of `previews` on purpose; without it reports are dropped).
- **New columns:** the table is created on first use. Add a new column to `MORE`, and an older table gets it with the first report that needs it.
- **Judging:** `lab.js --real` judges these rows by the same measures as simulated wars, so keep the meaning of dead air and the format of `story` alike in both.
- **Tests do not count:** `stats.js` sends nothing when `navigator.webdriver` is set.

## What is kept

For each person in each war:

- a random number standing for their browser, and one for the war
- the kind of war (first war, solo, campaign, online or online in teams), how many people and rivals, the difficulty, the mission
- when it started and ended, and the result: won, lost or conceded, with their team if they had one, days, duels won, captures
- the kind of map, how long it ran, how long they played it, and how long nothing happened to them
- which morning cards they took and left, and how many rivals were left
- everyone's number of troops and buildings at each dawn (not in teams)

An unfinished war is reported when they look away from the page, at most once a day of the war. The practice map, branch previews, local copies and browsers driven by scripts are not counted. Anyone can send made-up reports, so take the numbers as a guide.

## Setting up the database

To turn statistics off, remove the `d1_databases` line from `wrangler.jsonc`. For a copy of your own:

1. In the Cloudflare dashboard open **Storage & databases**, then **D1**, and create a database called `skirmish-stats`.
2. Put its ID in the `d1_databases` line and push. The table makes itself when the first report arrives.
3. To see the numbers, paste a question from `worker/queries.sql` into the database's **Console**.
