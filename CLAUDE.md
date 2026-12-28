# CLAUDE.md

Skirmish is a real-time war game: plain HTML, CSS and JavaScript in `public/`, with no bundler or linter, plus one Cloudflare Worker (`worker/relay.mjs`) that serves it and runs online rooms.

`README.md` says what each file does. Keep it a short index. Anything worth knowing about one part of the code goes in its page below, and only if the code does not already say it: numbers and rules that are plain from `RULES` and its comments go stale when repeated.

## Commands

    npm install
    npm run dev                     # game and rooms locally (wrangler dev)
    npm test                        # the everyday tests (takes a few minutes)
    node test/<name>.js             # any one test

Every push to `main` goes live; other branches get a preview. Edit `public/`, never `dist/`, which is a copy made by the build.

To play the running game and take screenshots, use the `run-skirmish` skill. To improve the engine, the rules or the computer in general, use `improve-sim`.

## How it fits together

- **The simulation is the centre.** `Sim.create()` returns a plain JSON state `s`, and `Sim.step(s, 1/30)` advances it. All balance numbers are in `RULES` at the top of `sim.js`.
- **Everyone uses the same commands**, whether from a finger, the network or the AI. People's go through `Sim.apply(s, pid, cmd)`, which must treat its input as untrusted.
- **Online play is lockstep.** Every browser runs the same simulation and only commands travel.
- **Everything else reacts to events.** The simulation pushes them with `emit(s, kind, data)` into `s.ev`. `render.js`, `music.js` and `main.js` read them each frame, then `main.js` empties the list.
- **Scripts are plain globals** (`Sim`, `AI`, `Render`…), loaded in the order listed in `index.html`. `sim.js`, `ai.js`, `coach.js`, `campaign.js`, `songs.js` and `faces.js` also export through `module.exports`, so tests can run them in Node.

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
| Rules, terrain, boats, walls, teams, endgame (`sim.js`) | [simulation](.claude/rules/simulation.md) |
| Computer players (`ai.js`) | [computer](.claude/rules/computer.md) |
| Rooms and the relay (`net.js`, `worker/relay.mjs`) | [online](.claude/rules/online.md) |
| The map and the pieces (`render.js`) | [drawing](.claude/rules/drawing.md) |
| Music and sounds (`music.js`, `songs.js`) | [sound](.claude/rules/sound.md) |
| Input, menus, the rules page (`main.js`, `guide.js`) | [interface](.claude/rules/interface.md) |
| The first war and the practice map (`coach.js`, `tutorial.js`) | [learning](.claude/rules/learning.md) |
| Missions and characters (`campaign.js`, `faces.js`) | [campaign](.claude/rules/campaign.md) |
| Anonymous statistics (`stats.js`, `worker/stats.mjs`) | [stats](.claude/rules/stats.md) |
| Build, deploy and hosting (`worker/build.js`, `wrangler.jsonc`) | [deploying](.claude/rules/deploying.md) |
| Tests (`test/`) | [testing](.claude/rules/testing.md) |
| How to judge a change, and what was tried before (`test/lab.js`) | [measuring](.claude/rules/measuring.md) |

## Which tests to run

`npm test` covers only some of them, so also run what matches your change. `<dir>` is an existing folder for screenshots. The first lines of each script say what it checks and what it takes.

- Some scripts only print numbers to judge, so exit code 0 from them says nothing. [testing](.claude/rules/testing.md) lists them.
- A change to the rules or the computer is worth keeping only by *How to decide* in [measuring](.claude/rules/measuring.md).

| Changed | Run |
| --- | --- |
| Rules in `sim.js` | `fights.js`, `exact.js` |
| `sim.js` or `ai.js`, only to make it faster | `same.js [commit]`, `speed.js [commit]` |
| Wagons, harbours, boats | `cargo.js`, `lab.js 2,4 --shape sea --set harbour.on=false` |
| Maps, water, ways round | `maps.js`, `bias.js`, `fair.js` |
| Balance or `ai.js` | `lab.js --vs origin/main`, also with `--suite skill`, `styles`, `cards` and `strategies`; `balance.js 4 normal`, `bias.js`, `idle.js` |
| How the computer decides | `brains.js --level hard`, `cast.js`, `same.js` with the old `sim.js` (the campaign must not notice) |
| A new mechanic | its strategy in `strategies.js`, then `lab.js 2,4 --suite strategies --vs origin/main` |
| Input, HUD, menus | `play.js <dir>`, `feel.js <dir>` |
| The first war, its coach, or anything it teaches | `first.js <dir>` |
| Practice map | `lesson.js <dir>` |
| Endgame, siege crate, conceding | `fights.js`, `endgame.js <dir>`, `net.js <dir> concede` |
| Campaign | `missions.js`, `campaign.js <dir>` |
| `music.js`, `songs.js` | `music.js` |
| Teams, or who counts as a rival | `teams.js`, `net.js <dir> teams`, `net.js <dir> coop` |
| Online play | `net.js <dir>`, `relay.js <dir>` |
| Statistics, or how a war starts or ends | `stats.js` |
| `worker/build.js`, or the build code in `index.html` | `mixed.js` |

## Adding a mechanic

It should get all of these. `npm test` fails without the first:

- a plan built on it in `strategies.js`, and one for each common mix with older ones
- a sound, in `music.js`
- a line on the rules page (`guide.js`)
- a cue in `coach.js` if a first war is likely to meet it, otherwise a line in `NOTES` (`main.js`)
- a campaign mission where it is met alone
