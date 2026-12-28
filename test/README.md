# Tests

    npm test                        # the everyday ones, marked * below. Takes a few minutes
    node test/<name>.js             # any one by itself

`shots` stands for an existing folder that screenshots go to. Tests marked B play in a real browser and need [Playwright](https://playwright.dev). Most take options, listed at the top of each file. [CLAUDE.md](../CLAUDE.md) says which to run after which change.

## Does it work?

| Test | | What it checks |
| --- | --- | --- |
| `exact.js` | * | Repeatable maths, and bad commands are ignored |
| `teams.js` | * | Rules between teammates, and wars between teams of computers |
| `maps.js` | * | Every kind of map: nobody cut off or in the water, ways round lakes |
| `cargo.js` | * | Wagons and boats: hauling, robbing, sailing, landing, saving |
| `mixed.js` | * B | A browser given a mix of old and new files sorts itself out |
| `relay.js shots` | * B | The real relay, attacked and played through |
| `stats.js` | * B | The anonymous reports, and every question in `queries.sql` |
| `lab.js check` | * | The lab itself |
| `fights.js` | | Does good play beat numbers? Idle troops, crates, old saves |
| `same.js origin/main` | | Every war comes out exactly as on another commit |
| `play.js shots` | B | The whole game, with mouse and touch |
| `feel.js shots` | B | Touch: flicks, pinches, taps, buzzes, on a phone |
| `first.js shots` | B | The first war: does following the coach win it? |
| `lesson.js shots` | B | The practice map, start to finish |
| `campaign.js shots` | B | Campaign screens, saving, winning and losing |
| `endgame.js shots` | B | The announcement, the siege crate, conceding |
| `net.js shots` | B | Several players in one stand-in room |
| `music.js` | B | Every piece and every sound: loudness, clipping, cost |

## Is it a good game?

[METRICS.md](METRICS.md) says what these measure and how to decide.

| Test | What it tells |
| --- | --- |
| `improve.js` | All the measures on one page, and what misses its aim. With `--vs origin/main`: what got better or worse |
| `lab.js` | Is it short, dramatic and fair? Scorecards, and one set of rules against another |
| `lab.js 2,4 --suite strategies` | How many ways of playing can win, and does one beat them all? |
| `missions.js` | Can bots win each campaign mission, does idling lose them, and do they get harder? |
| `cast.js` | Is each temper balanced, and can you tell it from the others? |
| `brains.js 2,4` | Is the computer cleverer than on `main`? Both at one table |
| `tune.js hard` | Looks for better numbers for a level by itself |
| `balance.js 4 normal` | Games between computers: length, winners, speed |
| `bias.js`, `fair.js` | Is any seat favoured? Does one keep winning the same map? |
| `idle.js` | How long does a player who does nothing last? |
| `speed.js origin/main` | Time for a step, against another commit |
