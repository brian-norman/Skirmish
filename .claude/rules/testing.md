---
paths:
  - "test/**"
  - "tools/lab/**"
  - "vitest.config.ts"
  - "playwright.config.ts"
---

# Testing

Whatever passes or fails is a test, in `test/`. Whatever prints numbers for people to judge is an instrument, in `tools/lab/`, and runs by itself with `node`: exit code 0 says nothing there. The first lines of each file say what it is for and which settings it takes.

| Folder | What is in it | Run by |
| --- | --- | --- |
| `test/unit/` | The rules and the server's clock, in Node | Vitest |
| `test/wars/` | Whole wars, played on every core: the recorded ones, the missions, the tempers | Vitest |
| `test/server/` | The real Worker, spoken to without a page: how it takes abuse, and how evenly the turns come. It runs after the others, as it needs a quiet computer | Vitest |
| `test/pages/` | The game in a browser. `online/` has several people in one room | Playwright |
| `test/support/` | What the page tests share | |

    npm run test:unit                           # everything in Node
    npx vitest run fights                       # one file, by a part of its name. -t "a part of a test's name"
    npm run test:pages                          # everything in a browser
    npx playwright test play                    # one file. -g "a part of a test's name"
    npx playwright test net -g 'teams|coop'     # some of the online cases
    npm run test:changed                        # what differs from origin/main, or from the commit named after --
    npm run coverage                            # which lines of src/ the tests in Node reach. A map, not a mark. Takes seven minutes

- **Checks are soft:** `expect.soft` lets a test go on after one that fails, so a failure names everything that is wrong. The words with it are what should be true.
- **When a page test fails,** its screenshots, the errors of the page and what online pages were doing are in `test-results/`, and `npx playwright show-report` shows them.
- **A test that fails now and then is a fault,** in the test or in the game. Nothing is tried twice here. On GitHub the page tests are, once, and what passed only then is reported as flaky.
- **New tests keep strict types.** Files that begin with `@ts-nocheck` are waiting to get theirs. A page test that keeps something on the page and reads it by its bare name needs that name in `SET_BY_TESTS` (`oxlint.config.ts`).

## What to run besides the tests

Only whoever makes a change knows whether these apply.

| The change | Run |
| --- | --- |
| More to draw, or meant to be faster to draw | `node tools/lab/frames.js origin/main` |
| `sim.ts` or `ai.ts`, only faster | The recorded wars must pass as they are. Then `node tools/lab/same.js`, and `node tools/lab/speed.js origin/main` |
| How wars go | Record them again with `node tools/lab/golden.ts`, then `node tools/lab/improve.js --vs origin/main`, and decide by [measuring](measuring.md) |
| How the computer decides | `node tools/lab/brains.js --level hard`. In `same.js` the campaign must not notice |
| Maps, water or ways round | `node tools/lab/bias.js` and `node tools/lab/fair.js` |
| Wagons | `node tools/lab/lab.js 4 --set wagon.on=false` |
| A new mechanic | Its plan in `tools/lab/strategies.js`, then `node tools/lab/lab.js 2,4 --suite strategies --vs origin/main` |

## Single tests

- **`golden`** plays the wars recorded in `golden.json`, and fails on any change to how one goes. If that is the purpose of the change, record again and commit `golden.json` with it. `engines` plays some of them in the built game, in every browser.
- **`engines`** skips Firefox and Safari's engine when they are not there: `npx playwright install firefox webkit`. GitHub has all three.
- **`fights`** can try other rule values without editing them: `SET=charge.run=60,troop.turn=2 npx vitest run fights`.
- **`lab`** fails when a mechanic has no plan in `strategies.js`.
- **`properties`** sends made-up commands, different ones every time. A failure prints the seed and the path that bring it back.
- **`net`** plays the cases of `online/cases.ts` with the real `Room` in the test's own process, behind the bad phone networks of `room.ts`. `relay` plays the most important ones on the real Worker. `RELAY=https://… npx playwright test net` plays them on a running copy, which can be the live site, but there only a page's own connection can be made to fail.
- **`music`** writes what it hears as files with `WAV=/tmp/wavs`.

## Driving the page

- **`support/game-page.ts`** has the `test` that page tests start from: `open` gives a page with saves of its own, `picture` takes a screenshot into the folder of the test, and `hand` plays with a mouse or a finger. Those of `online/` start from `table.ts`, which seats people in a room.
- Page tests open the game as it ships, from `dist/`, built once for the whole run.
- `debug.ts` lets a page test reach the modules (`Sim`, `Net`…), and `support/debug-globals.d.ts` declares them. They cannot be changed from outside. To have an online war played with something else, replace a part in `Net.parts`, as `cases.ts` and `pace.test.ts` do.
- `__game` in the browser exposes the current state, camera and view.
- Until `__game.opening` is false the camera moves by itself, so wait for that before aiming at the map.
- The menu asks for rivals and difficulty on a second screen, so press `#soloBtn` before `#play`.

## Keeping it quick, and steady

- **Page tests with one player** run their page's time five times as fast (`warp.ts`). Wait in the page's time (`page.waitForTimeout`), never by the clock of the computer. `open(…, { fast: false })` leaves time alone, for `feel` and `walls`, which are about how long a touch takes. So does online play, where the server keeps real time.
- **Online cases** draw few frames a second (`FPS` in `table.ts`), and only the first page plays music, so that many can run at once.
- **The projects in `playwright.config.ts`** share out the computer. With too many workers, pages miss their deadlines and online wars stutter. How long a touch takes is measured in `real-time`, one test at a time.
- **Many wars at once** go through `tools/lab/farm.ts`. It keeps its processes, because a new one plays slowly until it has warmed up.
- **`tools/lab/versions.js`** loads the game of another commit, for `same`, `speed`, `brains` and `lab.js --vs`.

## Judging a change to the rules

Use `lab.js`, and decide by [measuring](measuring.md). Do not compare rules with `balance.js`, which stops at a time limit.
