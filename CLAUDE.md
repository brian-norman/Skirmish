# CLAUDE.md

Skirmish is a real-time war game: plain HTML, CSS and JavaScript in `public/`, with no bundler or linter, plus one Cloudflare Worker (`worker/relay.mjs`) that serves it and runs online rooms.

`README.md` says what each file does. Keep it a short index. Anything worth knowing about one part of the code goes in its page below, and only if the code does not already say it: numbers and rules that are plain from `RULES` and its comments go stale when repeated.

Pages and comments describe the game as it is now. Never record what was tried, dropped or measured before, or use it as a reason against an idea: the owner does that remembering, and any idea may be tried again.

## Commands

    npm install
    npm run dev                     # game and rooms locally (wrangler dev)
    node test/verify.js             # the tests this change needs
    npm test                        # the everyday tests, whatever changed
    node test/<name>.js             # any one test

Every push to `main` goes live; other branches get a preview. Edit `public/`, never `dist/`, which is a copy made by the build.

To check a change, use the `verify` skill. To play the running game and take screenshots, use `run-skirmish`. To improve the engine, the rules or the computer in general, use `improve-sim`.

## How it fits together

- **The simulation is the centre.** `Sim.create()` returns a plain JSON state `s`, and `Sim.step(s, 1/30)` advances it. All balance numbers are in `RULES` at the top of `sim.js`.
- **Everyone uses the same commands**, whether from a finger, the network or the AI. People's go through `Sim.apply(s, pid, cmd)`, which must treat its input as untrusted.
- **Online play is lockstep.** Every browser runs the same simulation and only commands travel. The server keeps the clock and never waits for a player.
- **Everything else reacts to events.** The simulation pushes them with `emit(s, kind, data)` into `s.ev`. `render.js`, `music.js` and `main.js` read them each frame, then `main.js` empties the list.
- **Scripts are plain globals** (`Sim`, `AI`, `Render`…), loaded in the order listed in `index.html`. `sim.js`, `ai.js`, `coach.js`, `campaign.js`, `songs.js`, `faces.js`, `director.js`, `booth.js`, `awards.js` and `score.js` also export through `module.exports`, so tests can run them in Node.

## Never break these

- **Repeatable:** in `sim.js` and `ai.js`, no `Math.random`, built-in trigonometry, `Math.hypot`, `**` or clocks. Use `Sim.rnd(s)`, `Sim.sin`, `Sim.cos` and `Sim.atan2`; `+ - * /` and `Math.sqrt` are safe.
- **Plain data:** the state must survive `JSON.stringify` and go on exactly alike afterwards, AI timers included. It is saved, cloned, and handed to returning players.
- **New state** that affects play belongs in `mark(s)`, the fingerprint players compare to detect drift, and needs a default in `fit(s)` so older saves still load.
- **Rivals:** never write `t.o !== pid` to mean a rival. Ask `Sim.ally(s, a, b)`, which is also true for the same player.
- **Readers only read:** drawing, sound and menus never change the state. Motion that is only for show lives in `render.js`.
- **Fair seats:** when picking from the terrain take the nearest, not the first, or seat 0 gains an edge.
- **Reduced motion:** `view.calm` must switch off shake, slow motion, vibration and decorative movement.
- **Privacy:** never send names, room codes or anything else about a person with the statistics.

## Read before you change

Each page has the rules and reasons for one part. Claude Code loads it by itself when you open a matching file, but not when you edit through the shell, so then read it first.

| Part | Page |
| --- | --- |
| Rules, terrain, walls, teams, endgame (`sim.js`) | [simulation](.claude/rules/simulation.md) |
| Computer players (`ai.js`) | [computer](.claude/rules/computer.md) |
| Rooms, the relay and the score and the awards (`awards.js`, `score.js`, `net.js`, `worker/relay.mjs`, `worker/war.mjs`) | [online](.claude/rules/online.md) |
| The map and the pieces (`render.js`) | [drawing](.claude/rules/drawing.md) |
| Music and sounds (`music.js`, `songs.js`) | [sound](.claude/rules/sound.md) |
| Input, menus, the rules page (`main.js`, `guide.js`) | [interface](.claude/rules/interface.md) |
| The first war and the practice map (`coach.js`, `tutorial.js`) | [learning](.claude/rules/learning.md) |
| Watching a war: the camera and the commentators (`director.js`, `booth.js`) | [watching](.claude/rules/watching.md) |
| Missions and characters (`campaign.js`, `faces.js`) | [campaign](.claude/rules/campaign.md) |
| Anonymous statistics (`stats.js`, `worker/stats.mjs`) | [stats](.claude/rules/stats.md) |
| Build, deploy and hosting (`worker/build.js`, `wrangler.jsonc`) | [deploying](.claude/rules/deploying.md) |
| Tests (`test/`) | [testing](.claude/rules/testing.md) |
| How to judge a change (`test/lab.js`) | [measuring](.claude/rules/measuring.md) |

## Before you push

Use the `verify` skill. `node test/verify.js` picks the tests that the changed files need and runs them side by side; nothing on GitHub does. A new test, or a new file in `public/` or `worker/`, needs its line in the lists at the top of that script.

## Adding a mechanic

It should get all of these. `npm test` fails without the first:

- a plan built on it in `strategies.js`, and one for each common mix with older ones
- a sound, in `music.js`
- a line on the rules page (`guide.js`)
- what it is worth to the camera (`big` in `director.js`) and, if it is a great moment, a beat with lines from every commentator (`booth.js`)
- a cue in `coach.js` if a first war is likely to meet it, otherwise a line in `NOTES` (`main.js`)
- a campaign mission where it is met alone
