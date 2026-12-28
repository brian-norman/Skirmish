---
paths:
  - "test/**"
---

# Testing

Every script in `test/` stands alone, except the helpers `room.js`, `serve.js`, `metrics.js` and `strategies.js`.

## Reading the result

- The checks print `ok` / `FAIL` lines and exit non-zero on failure.
- `lab` (except `lab.js check`), `balance`, `bias`, `fair`, `idle`, `brains`, `speed`, `tune` and `improve` only print numbers to judge. Exit code 0 from them says nothing.

## What they need

- Playwright, which is not in `package.json`: `campaign`, `endgame`, `feel`, `first`, `lesson`, `mixed`, `music`, `net`, `play`, `relay` and `stats`, and so `npm test`.
- The rest run in Node alone, as do the bots of `first.js`.

## Options worth knowing

- `fights.js` can try other rule values without editing them: `SET=charge.run=60,troop.turn=2 node test/fights.js`.
- `same.js`: every war must come out exactly as before. A mission whose map, words or push changed will differ; the ordinary wars must not.
- `fair.js [players] [shape] [climate]`: does one seat keep winning the same map?
- `brains.js [players]` puts the new computer against the old at one table.
- `first.js <dir> [botsdesk, botsphone, desk or phone]` and `lesson.js <dir> [fights, desk, phone or wrong]` run one part.
- `missions.js [wars] [mission or foe]`: one mission takes seconds, all of them four minutes.
- `teams.js [wars]` sets how many wars each line-up plays.
- `music.js [dir]` puts WAV files in `dir` to listen to.
- `net.js <dir> [case]` has the cases `codes`, `morning`, `leaderLeaves`, `blip`, `dropout`, `asleep`, `reload`, `alone`, `eight`, `teams`, `concede`, `coop` and `war`. They use `room.js`, a deliberately slow and lossy stand-in for the relay. Set `RELAY=https://…` to run them against a real one, including the live site.
- `improve.js [--vs commit]` runs all the measures and ends with a list of what misses its aim. `tune.js` looks for better numbers for a level by itself.

## Judging a change to the rules

- Use `lab.js`. Do not compare rules with `balance.js`, which stops at a time limit.
- `test/METRICS.md` defines what the game aims for (short, dramatic, fair, varied) and how to decide: clearly raise *In doubt*, *Days with a twist* or *Rivals apart*, clearly lower none of the three, and push nothing out of its aim.
- `metrics.js` holds the same definitions as code. Change both together.
- `lab.js` keeps its wars in `test/.lab`, so more wars only cost the new ones.

## Strategies

- `strategies.js` is the catalog of plans people are likely to follow. `lab.js --suite strategies` says how many are viable, and whether one beats them all.
- A new mechanic needs at least one plan built on it, and one for each common mix with older ones. `npm test` fails when a new entry in `RULES` is neither used by a plan nor excused in `AMBIENT`.
- A weak plan may only be a weak script, so improve the script before the rule.
