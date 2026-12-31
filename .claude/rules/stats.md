---
paths:
  - "src/stats.ts"
  - "src/stats/**"
  - "src/protocol.ts"
  - "src/main/leaving.ts"
  - "src/main/end-screen.ts"
  - "worker/stat*.ts"
  - "worker/queries.sql"
  - "test/unit/stats/**"
  - "test/unit/worker/stat*.ts"
  - "test/pages/online/stats.test.ts"
  - "test/pages/online/stats/**"
---

# Statistics

They are anonymous and optional.

- **Reporting:** `countWar(mode, …)` in `src/main/war.ts` reports a war when it starts, and `closeBooks` in `end-screen.ts` how it ended. `session.warStats` is saved with the war, so a resumed one is not counted twice.
- **During a war:** `Stats.watch` runs every frame and keeps count in its `seen`, a `Tally` (`src/stats/tally.ts`). `Stats.away` reports how far somebody got when they leave the page (`leaving.ts`), go to the menu (`returnToMenu`) or start another war in its place (`countWar`), so an unfinished row says where they gave up and how.
- **What is sent** is `StatReport` in `src/protocol.ts`, which the page and the Worker share.
- **Storing:** `worker/stat-report.ts` checks each report, and `stats.ts` writes one row per person per war to D1 (binding `STATS`; without it reports are dropped).
- **New columns:** add one to `MORE` in `worker/stat-table.ts`, and an older table gets it with the first report that needs it.
- **Judging:** `lab.ts --real` judges these rows by the same measures as simulated wars, so keep the meaning of dead air and the format of `story` alike in both.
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
- how many orders they gave
- when they left or it ended, their number of troops and the strongest rival's
- how they last left it: by looking away from the page, by the menu, or for a new war

An unfinished war is reported when somebody goes to the menu or replaces it, and at most once a day of the war when they look away. The practice map, branch previews, local copies and browsers driven by scripts (`navigator.webdriver`) are not counted. Anyone can send made-up reports, so take the numbers as a guide.
