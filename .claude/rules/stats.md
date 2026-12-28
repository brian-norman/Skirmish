---
paths:
  - "public/stats.js"
  - "worker/stats.mjs"
  - "worker/queries.sql"
  - "test/stats.js"
---

# Statistics

They are anonymous and optional. Never send names, room codes or anything else about a person, and keep the list in `docs/HOSTING.md` true.

- **Reporting:** `counted(mode, …)` in `main.js` reports a war when it starts, and `finish` how it ended. `war` is saved with the war, so a resumed one is not counted twice.
- **During a war:** `Stats.watch` runs every frame and keeps count in `war.seen`. `away` reports how far somebody got when they leave the page, so an unfinished row says where they gave up.
- **Storing:** `worker/stats.mjs` checks each report and writes one row per person per war to D1 (binding `STATS`, left out of `previews` on purpose; without it reports are dropped).
- **New columns:** the table is created on first use. Add a new column to `MORE`, and an older table gets it with the first report that needs it.
- **Judging:** `lab.js --real` judges these rows by the same measures as simulated wars, so keep the meaning of dead air and the format of `story` alike in both.
- **Tests do not count:** `stats.js` sends nothing when `navigator.webdriver` is set.
