# Skirmish

[![Deploy status](https://img.shields.io/github/check-runs/brian-norman/Skirmish/main?nameFilter=Workers%20Builds%3A%20skirmish&label=deploy)](https://github.com/brian-norman/Skirmish/commits/main)

A minimalist real-time war game for the browser, alone or with up to eight people. TypeScript, without a framework.

**[Play it here](https://skirmish.briankn8.workers.dev/)**. The game teaches itself: start with the first war, or open the rules from the menu.

## Run it

With [Node](https://nodejs.org) 24 or newer:

    npm install
    npm run dev                     # then open http://localhost:8787

That includes online rooms, and builds the game again whenever a file changes.

The tests take a few minutes, and need a browser from [Playwright](https://playwright.dev), once:

    npx playwright install chromium
    npm test

Every push to `main` goes live. To host a copy of your own, see [deploying](.claude/rules/deploying.md).

## Find your way

| To read about | Go to |
| --- | --- |
| How the code fits together, and which tests to run | [CLAUDE.md](CLAUDE.md) |
| One part of the game: the simulation, the campaign, hosting… | [.claude/rules/](.claude/rules) |
| What makes a good war | [measuring](.claude/rules/measuring.md) |
| What is kept in the anonymous statistics | [stats](.claude/rules/stats.md#what-is-kept) |

Every area of the game is a file in `src/` with a folder of the same name behind it. The file is all that the others use, and its first lines say what is where in the folder. Types are in the folder's `types.ts`.

| In `src/` | |
| --- | --- |
| `sim.ts` | The whole game as plain data. All balance numbers are in `sim/rules.ts`, and what everything means is in `sim/types.ts` |
| `ai.ts` | The computer players: how clever, and each with a way of its own |
| `campaign.ts`, `faces.ts` | The campaign, with a file for each mission, and its characters' faces |
| `coach.ts`, `tutorial.ts` | The first war, the practice map |
| `guide.ts` | The rules page. Its words are in `guide/pages.ts` |
| `render.ts` | Drawing: the ground, the pieces and everything over them |
| `songs.ts`, `music.ts` | The music as data; playing it, and every other sound |
| `main.ts` | Starts the game. The page is in `main/`: input, menus, saving, one file for each thing on it |
| `net.ts`, `relay-client.ts` | Online rooms: keeping in step, and the line to the server |
| `protocol.ts` | What pages and the server say to each other |
| `stats.ts` | Anonymous reports of how wars go |
| `seen.ts`, `marks.ts` | The war for those who only look at it; what is pointed out on the map |
| `debug.ts` | Lets the tests and the console reach the game |
| `style.css` | How the page looks |

| Elsewhere | |
| --- | --- |
| `worker/relay.ts` | The server: serves the game and connects online players |
| `worker/room.ts`, `worker/war.ts` | One online room, and the clock of its war |
| `worker/stats.ts`, `worker/queries.sql` | Stores the reports, and questions to ask them |
| `index.html` | The page |
| `public/` | The logo, `icon.svg`. `favicon.ico` and `apple-touch-icon.png` are the copies that browsers and phones show |
| `tools/build.ts`, `vite.config.ts` | Make the game that goes online, in `dist/` |
| `test/`, `vitest.config.ts`, `playwright.config.ts` | The tests: rules and whole wars in Node, and the game in a browser |
| `tools/lab/` | Instruments that measure how wars go, to judge a change by |
| `tools/test-changed.ts` | Runs the tests that a change can break |
| `oxlint.config.ts`, `tools/lint-rules.ts` | What the linter checks, and why |
