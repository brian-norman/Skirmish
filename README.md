# Skirmish

<img width="600" height="400" alt="xWheci" src="https://github.com/user-attachments/assets/40d6c0c5-54cb-4f5a-943a-b63617c1ac13" />

[![Deploy status](https://img.shields.io/github/check-runs/brian-norman/Skirmish/main?nameFilter=Workers%20Builds%3A%20skirmish&label=deploy)](https://github.com/brian-norman/Skirmish/commits/main)

A minimalist real-time war game for the browser, alone or with up to eight people. Plain HTML, CSS and JavaScript.

**[Play it here](https://skirmish.briankn8.workers.dev/)**. The game teaches itself: start with the first war, or open the rules from the menu.

## Run it

To play alone, open `public/index.html` in a browser. There is nothing to install or compile.

With online rooms, on this computer:

    npm install
    npm run dev                     # then open http://localhost:8787

The tests take a few minutes, and also need [Playwright](https://playwright.dev):

    npm test

Every push to `main` goes live. To host a copy of your own, see [deploying](.claude/rules/deploying.md).

## Find your way

| To read about | Go to |
| --- | --- |
| How the code fits together, and which tests to run | [CLAUDE.md](CLAUDE.md) |
| One part of the game: the simulation, the campaign, hosting… | [.claude/rules/](.claude/rules) |
| What makes a good war | [measuring](.claude/rules/measuring.md) |
| What is kept in the anonymous statistics | [stats](.claude/rules/stats.md#what-is-kept) |

| In `public/` | |
| --- | --- |
| `sim.js` | The whole game as plain data. All balance numbers are in `RULES` at the top |
| `ai.js` | The computer players |
| `main.js`, `render.js` | Input, menus and saving; drawing |
| `songs.js`, `music.js` | The music as data; playing it, and every other sound |
| `coach.js`, `tutorial.js`, `guide.js` | The first war, the practice map, the rules page |
| `campaign.js`, `faces.js` | The campaign, and its characters' faces |
| `director.js`, `booth.js` | For those who watch: where the camera looks, and what the commentators say |
| `awards.js` | One award for everyone at the end of an online war |
| `score.js` | Who has won how many wars in an online room |
| `net.js`, `relay-client.js` | Online rooms |
| `stats.js` | Anonymous reports of how wars go |
| `icon.svg` | The logo. `favicon.ico` and `apple-touch-icon.png` are the copies that browsers and phones show |
| `preview.jpg` | The picture shown with a link to the game |

| Elsewhere | |
| --- | --- |
| `worker/relay.mjs` | The server: serves the game and connects online players |
| `worker/war.mjs` | The clock of an online war |
| `worker/stats.mjs`, `worker/queries.sql` | Stores the reports, and questions to ask them |
| `worker/build.js` | Makes the copy that goes online |
| `itch/` | The page on itch.io, and `pack.js`, which makes the file to upload there |
