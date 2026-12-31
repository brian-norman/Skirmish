# CLAUDE.md

Skirmish is a real-time war game for the browser: `index.html` and TypeScript modules in `src/`, without a framework, which Vite builds into one page, one script and one stylesheet. One Cloudflare Worker (`worker/relay.ts`) serves it and runs online rooms.

`README.md` says what each file does. Keep it a short index. Anything worth knowing about one part of the code goes in its page below, and only if the code does not already say it: numbers and rules that are plain from `RULES` and its comments go stale when repeated.

Pages and comments describe the game as it is now. Never record what was tried, dropped or measured before, or use it as a reason against an idea: the owner does that remembering, and any idea may be tried again.

## Commands

    npm install
    npm run dev                     # game and rooms locally (wrangler dev)
    npm run build                   # the game as it ships, in dist/. The tests and wrangler do this by themselves
    npm run typecheck
    npm run lint                    # lint:fix also mends what it can, and formats
    npm run format
    npm run check                   # format, linter, types and every test: before a push
    npm test                        # every test
    npm run test:changed            # the tests that what differs from origin/main can break
    npx vitest run <name>           # one test that runs in Node: test/unit, test/wars, test/server
    npx playwright test <name>      # one that needs a browser: test/pages

Every push to `main` goes live; other branches get a preview. Edit `src/`, `worker/`, `index.html` and `public/` (pictures, served as they are), never `dist/`, which the build makes.

To check a change, use the `verify` skill. To play the running game and take screenshots, use `run-skirmish`. To improve the engine, the rules or the computer in general, use `improve-sim`.

## How it fits together

- **The simulation is the centre.** `Sim.create()` returns a plain JSON state `s`, and `Sim.step(s, 1/30)` advances it. All balance numbers are in `RULES` (`src/sim/rules.ts`).
- **Every area is a file with a folder behind it:** `src/<area>.ts` is its public face, and its header maps `src/<area>/`. From outside, use the face, and take types from `src/<area>/types.ts`. The linter insists on it for every area but `main`, and lists the few files that may do more (`SIDE_DOORS` in `oxlint.config.ts`). An area's own tests, in `test/unit/<area>/`, may look inside. The lab swaps `src/sim.ts` for another commit's to compare them.
- **Everyone uses the same commands**, whether from a finger, the network or the AI. People's go through `Sim.apply(s, pid, cmd)`, which must treat its input as untrusted.
- **Online play is lockstep.** Every browser runs the same simulation and only commands travel. The server keeps the clock and never waits for a player.
- **Everything else reacts to events.** The simulation pushes them with `emit(s, kind, data)` into `s.ev`. The drawing, the sound and the page read them each frame, then `src/main/loop.ts` empties the list.
- **Every file is a module** and imports what it uses, by its real name (`./sim.ts`). Most faces export functions and are used as `import * as Sim from './sim.ts'`. Those with a state of their own to look at (`Music`, `Net`, `Relay`, `Stats`) export one object. `src/main.ts` starts everything.
- **What the page can work out without the browser** is in files under `src/main/` that load in Node (`*-words.ts`, `wall-plan.ts`, `camera-maths.ts`…) and have unit tests. The file that touches the page calls them.
- **`debug.ts` puts the modules and `__game` on `globalThis`** for the tests and the console. The game itself never reads them there.
- **Node runs the `.ts` files as they are,** by leaving the types out, so tests and tools need no build. Use only types that can be left out: no enums, namespaces or parameter properties. What the tests load in Node must not touch the page while it loads.
- **Every `.ts` file has strict types, and the linter's rules hold everywhere.** Never switch either off for a whole file. Only the limits on length are off for tests.

## Never break these

- **Repeatable:** players' browsers must agree to the last bit (`test/pages/engines.test.ts` tries the built game in several). In the simulation, the computer, the campaign and the coach (`src/sim`, `ai`, `campaign`, `coach`), no `Math.random`, built-in trigonometry, `Math.hypot`, `**` or clocks: the linter refuses them. Use `Sim.rnd(s)`, `Sim.sin`, `Sim.cos` and `Sim.atan2`; `+ - * /` and `Math.sqrt` are safe.
- **Plain data:** the state must survive `JSON.stringify` and go on exactly alike afterwards, AI timers included. It is saved, cloned, and handed to returning players.
- **Names in the state** (`o`, `k`, `tx`, `ev`…) are the format of saves and of what travels between browsers. Never rename one.
- **New state** that affects play belongs in `mark(s)`, the fingerprint players compare to detect drift, and needs a default in `fit(s)` so older saves still load.
- **Rivals:** never write `t.o !== pid` to mean a rival. Ask `Sim.ally(s, a, b)`, which is also true for the same player.
- **Readers only read:** drawing, sound and menus never change the state. Motion that is only for show lives in `src/render/`.
- **Fair seats:** when picking from the terrain take the nearest, not the first, or seat 0 gains an edge.
- **Reduced motion:** `view.calm` must switch off shake, slow motion, vibration and decorative movement.
- **Privacy:** never send names, room codes or anything else about a person with the statistics.

## Read before you change

Each page has the rules and reasons for one part. Claude Code loads it by itself when you open a matching file, but not when you edit through the shell, so then read it first.

| Part | Page |
| --- | --- |
| Rules, terrain, walls, teams, endgame (`src/sim`) | [simulation](.claude/rules/simulation.md) |
| Computer players (`src/ai`) | [computer](.claude/rules/computer.md) |
| Rooms and the relay (`src/net`, `worker/`) | [online](.claude/rules/online.md) |
| The map and the pieces (`src/render`) | [drawing](.claude/rules/drawing.md) |
| Music and sounds (`src/music`, `src/songs`) | [sound](.claude/rules/sound.md) |
| Input, menus, the rules page (`src/main`, `src/guide`) | [interface](.claude/rules/interface.md) |
| The first war and the practice map (`src/coach`, `src/tutorial`) | [learning](.claude/rules/learning.md) |
| Missions and characters (`src/campaign`, `src/faces`) | [campaign](.claude/rules/campaign.md) |
| Anonymous statistics (`src/stats`, `worker/stat*.ts`) | [stats](.claude/rules/stats.md) |
| Build, deploy and hosting (`tools/build.ts`, `vite.config.ts`, `wrangler.jsonc`) | [deploying](.claude/rules/deploying.md) |
| Tests (`test/`), and which instruments a change calls for (`tools/lab/`) | [testing](.claude/rules/testing.md) |
| How to judge a change (`tools/lab/lab.ts`) | [measuring](.claude/rules/measuring.md) |

## Before you push

Use the `verify` skill. It runs `npm run check`, the same as GitHub does, and adds what no test can tell: which instruments the change calls for, and how it looks.

## Adding a mechanic

It should get all of these. `npm test` fails without the first, and a sound or a piece that is not in its list of names (`src/music/types.ts`, `src/render/types.ts`) fails the types:

- a plan built on it in `CATALOG` (`tools/lab/strategies.ts`), and one for each common mix with older ones
- a look on the map (`src/render/`), and its events in `EventMap` (`src/sim/types.ts`)
- a sound, in `src/music/accents/`, and the event that plays it in `src/music/heard-events.ts`
- a line on the rules page (`src/guide/pages.ts`)
- a cue in `CUES` (`src/coach/cues.ts`) if a first war is likely to meet it, otherwise a line in `NOTES` (`src/main/note-list.ts`)
- a campaign mission where it is met alone (`src/campaign/missions/`)
