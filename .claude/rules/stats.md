---
paths:
  - "public/stats.js"
  - "worker/stats.mjs"
  - "worker/queries.sql"
  - "test/stats.js"
---

# Statistics

They are anonymous and optional.

- **Reporting:** `counted(mode, …)` in `main.js` reports a war when it starts, and `finish` how it ended. `war` is saved with the war, so a resumed one is not counted twice.
- **During a war:** `Stats.watch` runs every frame and keeps count in `war.seen`. `away` reports how far somebody got when they leave the page, go to the menu or start another war in its place, so an unfinished row says where they gave up and how.
- **Storing:** `worker/stats.mjs` checks each report and writes one row per person per war to D1 (binding `STATS`; without it reports are dropped).
- **New columns:** add one to `MORE`, and an older table gets it with the first report that needs it.
- **Judging:** `lab.js --real` judges these rows by the same measures as simulated wars, so keep the meaning of dead air and the format of `story` alike in both.
- **Reading them:** paste a question from `worker/queries.sql` into the database's **Console** in the Cloudflare dashboard.

## What is kept

This is what players are promised, so keep it true. For each person in each war:

- a random number standing for their browser, and one for the war
- whether it was played on a phone, a tablet or a desktop
- where they came from: the tag in the link they followed (`?from=discord`), a room invite, itch.io, or the name of the site that linked here, never its full address
- the kind of war (first war, solo, campaign, online or online in teams), how many people and rivals, the difficulty, the mission
- when it started and ended, and the result: won, lost or conceded, with their team if they had one, days, duels won, captures
- the kind of map, how long it ran, how long they played it, and how long nothing happened to them
- which morning cards and which perk they took and left (online only if they chose it themselves), and how many rivals were left
- which characters the rivals were, and which one took their base
- when a war came down to two, how many troops each of the two had
- everyone's number of troops and buildings at each dawn (not in teams)
- how many orders they gave
- when they left or it ended, their number of troops and the strongest rival's
- how they last left it: by looking away from the page, by the menu, or for a new war

An unfinished war is reported when somebody goes to the menu or replaces it, and at most once a day of the war when they look away. The practice map, branch previews, local copies and browsers driven by scripts (`navigator.webdriver`) are not counted. Anyone can send made-up reports, so take the numbers as a guide.
