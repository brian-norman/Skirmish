---
paths:
  - "test/**"
  - "tools/lab/**"
  - "tools/*.ts"
  - "vitest.config.ts"
  - "playwright.config.ts"
  - "oxlint.config.ts"
  - "tsconfig.json"
  - "tools/tsconfig.json"
  - ".prettierrc.json"
  - ".prettierignore"
---

# Testing

Whatever passes or fails is a test, in `test/`. Whatever prints numbers for people to judge is an instrument, in `tools/lab/`, and runs by itself with `node`: exit code 0 says nothing there. The first lines of each file say what it is for and which settings it takes.

| Folder | What is in it | Run by |
| --- | --- | --- |
| `test/unit/<area>/` | One part of the game at a time, in Node. The folders mirror those of `src/`, and `worker/` | Vitest |
| `test/unit/` | What takes several parts: staged fights, made-up commands, an online war's pace, the bot that follows the coach. `tools/` has what the instruments work out without playing | Vitest |
| `test/wars/` | Whole wars, played on every core: the recorded ones, every kind of country, the missions, the tempers | Vitest |
| `test/server/` | The real Worker, spoken to without a page: how it takes abuse, and how evenly the turns come. It runs after the others, as it needs a quiet computer | Vitest |
| `test/pages/` | The game in a browser. `online/` has several people in one room. A long test is one file, and a folder of the same name with its parts | Playwright |
| `test/support/` | What tests of several folders share: `staged-war.ts` sets up small wars for those in Node, and most of the rest is for the page tests | |

    npm run test:unit                           # everything in Node
    npx vitest run fights                       # one file or folder, by a part of its name. -t "a part of a test's name"
    npm run test:pages                          # everything in a browser
    npx playwright test play                    # one file. -g "a part of a test's name"
    npx playwright test net -g 'teams|coop'     # some of the online cases
    npm run test:changed                        # what differs from origin/main, or from the commit named after --
    npm run coverage                            # which lines of src/ the tests in Node reach. A map, not a mark. Takes seven minutes

- **Checks are soft:** `expect.soft` lets a test go on after one that fails, so a failure names everything that is wrong. The words with it are what should be true. `expectSoon` (`page-play.ts`) is for a wait that the test cannot go on without.
- **When a page test fails,** its screenshots, the errors of the page and what online pages were doing are in `test-results/`, and `npx playwright show-report` shows them.
- **A test that fails now and then is a fault,** in the test or in the game. Nothing is tried twice here. On GitHub the page tests are, once, and what passed only then is reported as flaky.
- **A known bug that is not mended yet** gets a test of how it should be, marked `test.fails`, with a comment that says what is wrong. It passes for as long as the bug is there. Whoever mends it sees it fail, and takes off the marker.
- **Tests keep strict types,** like the rest. What a page test puts on the page is declared as a `var` in `support/debug-globals.d.ts`, and reached as `self.name`.

## When nothing may change

For a change that should leave the game as it is (faster, or easier to read), ask whatever sees the finest difference there:

| Where | What tells |
| --- | --- |
| Simulation, computer, campaign | `npx vitest run golden worlds`, then `node tools/lab/same.ts`, which compares more wars with another commit |
| Drawing | `node tools/lab/pictures.ts origin/main` compares every pixel |
| Music and sounds | `npx vitest run test/unit/music` for which sounds a war makes for whom, `npx playwright test music` for how each piece and sound comes out |
| Input, menus, online | The page tests |
| No slower | `node tools/lab/speed.ts origin/main` for the simulation, `node tools/lab/frames.ts origin/main` for drawing |

## What to run besides the tests

Only whoever makes a change knows whether these apply.

| The change | Run |
| --- | --- |
| More to draw, or meant to be faster to draw | `node tools/lab/frames.ts origin/main` |
| The simulation or the computer, only faster | The recorded wars must pass as they are. Then `node tools/lab/same.ts`, and `node tools/lab/speed.ts origin/main` |
| How wars go | Record them again with `node tools/lab/golden.ts`, then `node tools/lab/improve.ts --vs origin/main`, and decide by [measuring](measuring.md) |
| How the computer decides | `node tools/lab/brains.ts --level hard`. In `same.ts` the campaign must not notice |
| Maps, water or ways round | `node tools/lab/bias.ts` and `node tools/lab/fair.ts` |
| Wagons | `node tools/lab/lab.ts 4 --set wagon.on=false` |
| A new mechanic | Its plan in `tools/lab/strategies.ts`, then `node tools/lab/lab.ts 2,4 --suite strategies --vs origin/main` |

## Single tests

- **`golden`** plays the wars recorded in `golden.json`, and fails on any change to how one goes. If that is the purpose of the change, record again and commit `golden.json` with it. `engines` plays some of them in the built game, in every browser.
- **`worlds`** in `test/wars/` does the same for countries, with `worlds.json`: every shape in every climate. To record again: `npx vitest run test/wars/worlds -u`.
- **`engines`** skips Firefox and Safari's engine when they are not there: `npx playwright install firefox webkit`. GitHub has all three.
- **`fights`** can try other rule values without editing them: `SET=charge.run=60,troop.turn=2 npx vitest run fights`. For that, every test in its folder imports `other-rules.ts`.
- **`lab`** fails when a mechanic has no plan in `strategies.ts`.
- **`properties`** sends made-up commands, different ones every time. A failure prints the seed and the path that bring it back. Always `await fc.assert`, or a false one passes.
- **`attack`** makes all its connections from one address, and the relay takes 40 a minute. A new test there must keep the sum below that, and *guessing codes* stays last, because it uses them up.
- **`net`** plays the cases in `test/pages/online/cases/` with the real `Room` in the test's own process, behind the bad phone networks of `room.ts`. `relay` plays the most important ones on the real Worker. `RELAY=https://… npx playwright test net` plays them on a running copy, which can be the live site, but there only a page's own connection can be made to fail.
- **`music`** writes what it hears as files with `WAV=/tmp/wavs`.

## Driving the page

- **`support/game-page.ts`** has the `test` that page tests start from: `open` gives a page with saves of its own, and `picture` takes a screenshot into the folder of the test. Those of `online/` start from `table.ts`, which seats people in a room.
- **`support/page-play.ts`** has what a player does: `handOf` plays with a mouse or a finger, and there are ways through the menus and for waiting. `support/page-tools.ts` runs inside the page, as `self.tools`.
- Page tests open the game as it ships, from `dist/`, built once for the whole run.
- `debug.ts` lets a page test reach the modules (`Sim`, `Net`…), and `support/debug-globals.d.ts` declares them. They cannot be changed from outside. To have an online war played with something else, replace a part in `Net.parts`, as the online cases and `pace` do.
- `__game` in the browser exposes the current state, camera and view.
- Until `__game.opening` is false the camera moves by itself, so wait for that before aiming at the map.
- The menu asks for rivals and difficulty on a second screen, so press `#soloBtn` before `#play`.

## Keeping it quick, and steady

- **Page tests with one player** run their page's time five times as fast (`warp.ts`). Wait in the page's time (`page.waitForTimeout`), never by the clock of the computer. `open(…, { fast: false })` leaves time alone, for `feel` and `walls`, which are about how long a touch takes. So does online play, where the server keeps real time.
- **Online cases** draw few frames a second (`FRAMES_PER_SECOND` in `table.ts`), and only the first page plays music, so that many can run at once.
- **The projects in `playwright.config.ts`** share out the computer. With too many workers, pages miss their deadlines and online wars stutter. How long a touch takes is measured in `real-time`, one test at a time.
- **Many wars at once** go through `tools/lab/farm.ts`. It keeps its processes, because a new one plays slowly until it has warmed up.
- **`tools/lab/versions.ts`** loads the game of another commit, for `same`, `speed`, `brains`, `pictures` and `lab.ts --vs`. It swaps the public faces (`src/sim.ts`, `src/ai.ts`), so nothing may reach past them into a folder. The linter refuses it.

## Judging a change to the rules

Use `lab.ts`, and decide by [measuring](measuring.md). Do not compare rules with `balance.ts`, which stops at a time limit.
