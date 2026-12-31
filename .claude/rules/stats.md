---
paths:
  - "src/stats.ts"
  - "src/protocol.ts"
  - "worker/stats.ts"
  - "worker/queries.sql"
  - "test/pages/online/stats.test.ts"
---

# Statistics

They are anonymous and optional.

- **Reporting:** `counted(mode, …)` in `main.ts` reports a war when it starts, and `finish` how it ended. `war` is saved with the war, so a resumed one is not counted twice.
- **During a war:** `Stats.watch` runs every frame and keeps count in `war.seen`. `away` reports how far somebody got when they leave the page, so an unfinished row says where they gave up.
- **What is sent** is `StatReport` in `src/protocol.ts`, which the page and the Worker share.
- **Storing:** `worker/stats.ts` checks each report and writes one row per person per war to D1 (binding `STATS`; without it reports are dropped).
- **New columns:** add one to `MORE`, and an older table gets it with the first report that needs it.
- **Judging:** `lab.js --real` judges these rows by the same measures as simulated wars, so keep the meaning of dead air and the format of `story` alike in both.
- **Reading them:** paste a question from `worker/queries.sql` into the database's **Console** in the Cloudflare dashboard.

## What is kept

This is what players are promised, so keep it true. For each person in each war:

- a random number standing for their browser, and one for the war
- whether it was played on a phone, a tablet or a desktop
- the kind of war (first war, solo, campaign, online or online in teams), how many people and rivals, the difficulty, the mission
- when it started and ended, and the result: won, lost or conceded, with their team if they had one, days, duels won, captures
- the kind of map, how long it ran, how long they played it, and how long nothing happened to them
- which morning cards they took and left, and how many rivals were left
- which characters the rivals were, and which one took their base
- when a war came down to two, how many troops each of the two had
- everyone's number of troops and buildings at each dawn (not in teams)

An unfinished war is reported at most once a day of the war. The practice map, branch previews, local copies and browsers driven by scripts (`navigator.webdriver`) are not counted. Anyone can send made-up reports, so take the numbers as a guide.
