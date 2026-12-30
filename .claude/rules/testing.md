---
paths:
  - "test/**"
---

# Testing

The first lines of each script say what it checks and what it takes. They are modules, and import the game from `src/`. Those that need a browser import `playwright`, whose Chromium comes with `npx playwright install chromium`.

- **Exit codes:** the checks print `ok` / `FAIL` lines and exit non-zero on failure. `lab` (except `lab.js check`), `balance`, `bias`, `fair`, `idle`, `brains`, `speed`, `frames`, `tune` and `improve` only print numbers to judge, so exit code 0 from them says nothing.
- **`fights.js`** can try other rule values without editing them: `SET=charge.run=60,troop.turn=2 node test/fights.js`.
- **`same.js`** will show a difference in a mission whose map, words or push changed. The ordinary wars must have none.
- **`golden.js`** fails on any change to how a war or mission goes. If that is the purpose of the change, record again with `--write` and commit `golden.json` with it.
- **`engines.js`** plays some of those wars in the built game, inside a browser. It adds Firefox and Safari's engine when they are there: `npx playwright install firefox webkit`.
- **`lint.js`** and **`types.js`** are `npm run lint` and `npm run typecheck`, for `verify.js`. A page test that keeps something on the page and reads it by its bare name needs that name in `SET_BY_TESTS` (`oxlint.config.ts`).
- **`versions.js`** loads the game of another commit, for `same`, `speed`, `brains`, `frames` and `lab.js --vs`.
- **`missions.js`** takes seconds for one mission and about two minutes for all of them.
- **`net.js`** lists its cases in `cases`. They run the real `Room` in the test's own process, behind the bad phone networks of `room.js`. `RELAY=https://…` can also be the live site, but only a page's own connection can be made to fail there.

## Driving the page

- **`page.js`** opens the game for the page tests, plays it with a mouse or a finger, and reports. `worker.js` runs the real Worker, also for the `run-skirmish` driver.
- Page tests open the game as it ships, from `dist/`. `serve.js` builds it first, and `verify.js` once for all of its tests.
- `debug.ts` lets a page test reach the modules (`Sim`, `Net`…). They cannot be changed from outside. To have an online war played with something else, replace a part in `Net.parts`, as `net.js` and `pace.js` do.
- `__game` in the browser exposes the current state, camera and view.
- Until `__game.opening` is false the camera moves by itself, so wait for that before aiming at the map.
- The menu asks for rivals and difficulty on a second screen, so press `#soloBtn` before `#play`.

## Keeping it quick

- **Page tests with one player** call `warp.js`, so their page's time runs five times as fast. Wait in the page's time (`page.waitForTimeout`), never by the clock of the computer. Not for `feel.js`, which is about how long a touch takes, nor for online play, where the server keeps real time.
- **Online cases** draw few frames a second (`FPS` in `net.js`), and only the first page plays music, so that many can run at once.
- **Many wars at once** go through `farm.js`. It keeps its processes, because a new one plays slowly until it has warmed up.
- **`verify.js`** fills the computer by `cores` in `TESTS`. When a test changes, measure it alone and correct `secs` and `cores`. Too low, and the online cases stutter and fail.

## Judging a change to the rules

Use `lab.js`, and decide by [measuring](measuring.md). Do not compare rules with `balance.js`, which stops at a time limit.
