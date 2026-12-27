# CLAUDE.md

This file provides guidance to Claude Code (claude.ai/code) when working with code in this repository.

Skirmish is a real-time war game: plain HTML, CSS and JavaScript in `public/`, with no bundler or linter, plus one Cloudflare Worker (`worker/relay.mjs`) that serves it and runs online rooms. See `README.md` for the rules, what each file does and how it is hosted.

## Commands

    npm install
    npm run dev                     # game and rooms locally (wrangler dev)
    npm test                        # mixed.js, exact.js, teams.js, maps.js, relay.js, stats.js, lab.js check (takes a few minutes)

Every file in `test/` except the helpers `room.js`, `serve.js`, `metrics.js` and `strategies.js` is a standalone script. The checks print `ok` / `FAIL` lines and exit non-zero on failure, while `lab`, `balance`, `bias`, `fair` and `idle` only print numbers to judge; run one directly with `node test/<name>.js`. `npm test` covers only some of them, so also run the ones that match your change:

| Changed | Run |
| --- | --- |
| Rules in `sim.js` | `fights.js` (staged fights, terrain, crates, crown, endgame, old saves), `exact.js` |
| Maps, water, ways round | `maps.js`, `bias.js`, `fair.js [players] [shape] [climate]` (does one seat keep winning the same map?) |
| Balance or `ai.js` | `lab.js --vs origin/main` (also with `--suite skill`, `styles`, `cards`, `strategies`), `balance.js 4 normal`, `bias.js`, `idle.js` |
| A new mechanic | its strategy in `strategies.js`, then `lab.js 2,4 --suite strategies --vs origin/main` |
| Input, HUD, menus | `play.js <dir>`, `feel.js <dir>` (touch) |
| Tutorial, or anything it teaches | `lesson.js <dir>` |
| Endgame, siege crate, conceding | `fights.js`, `endgame.js <dir>`, `net.js <dir> concede` |
| Campaign | `missions.js [wars] [mission or foe]` (can bots win it?), `campaign.js <dir>` (screens, saving) |
| `music.js`, `songs.js` | `music.js [dir]` (every piece and sound: clipping, loudness; `dir` gets WAV files to listen to) |
| Teams, or who counts as a rival | `teams.js [wars]`, `net.js <dir> teams`, `net.js <dir> coop` |
| Online play | `net.js <dir> [case]`, `relay.js <dir>` |
| `stats.js`, `worker/stats.mjs`, `queries.sql`, starting or ending a war | `stats.js` |

- To play the running game from a script and take screenshots, use the `run-skirmish` skill.
- `<dir>` is an existing folder for screenshots.
- `net.js` cases: `codes`, `morning`, `leaderLeaves`, `blip`, `dropout`, `asleep`, `reload`, `alone`, `eight`, `teams`, `concede`, `coop`, `war`. By default they use `room.js`, a deliberately slow and lossy stand-in for the relay. Set `RELAY=https://…` to run them against a real one, including the live site.
- `fights.js` can try other rule values without editing them: `SET=charge.run=60,troop.turn=2 node test/fights.js`.
- Browser tests need Playwright, which is not in `package.json`. `exact`, `teams`, `fights`, `bias`, `idle`, `balance`, `maps`, `fair` and `lab` run in Node alone.
- `lab.js` is how to judge a change to the rules. `test/METRICS.md` defines what the game aims for (short, dramatic, fair) and how to decide: raise *In doubt* and *Days with a twist*, and keep length and fairness inside their aims. `metrics.js` holds the same definitions as code; change both together. It keeps wars in `test/.lab`, so more wars only cost the new ones. `balance.js` stops at a time limit, so do not compare rules with it.
- `test/strategies.js` is the catalog of plans people are likely to follow, and `lab.js --suite strategies` says how many are viable and whether one beats them all. A new mechanic needs at least one plan built on it, and one for each common mix with older ones; `npm test` fails when a new entry in `RULES` is neither used by a plan nor excused in `AMBIENT`. A weak plan may only be a weak script, so improve the script before the rule.

## Deploying

Every push to `main` goes live through Cloudflare Workers Builds; other branches get a preview.

While an update spreads, a browser can be handed old and new files together. So Cloudflare serves a copy: `worker/build.js` puts `public/` in `dist/` (not in git) with one hash of it all in `index.html` and the last line of each script, and the page reloads itself if they disagree. Wrangler runs it before every deploy, preview and `wrangler dev` (`build` in `wrangler.jsonc`), so there is nothing to do after a change. Edit `public/`, never `dist/`, and keep `const mine = ''` in `index.html`, or the build fails. `mixed.js` tests all this; run it after touching `worker/build.js` or that part of the page. If an old branch still has lines saying `globalThis.build?.(…)` at the end of its scripts, drop them when merging.

## Architecture

Scripts are plain globals (`Sim`, `AI`, `Render`, `Songs`, `Music`, `Lesson`, `Guide`, `Faces`, `Campaign`, `Relay`, `Net`, `Stats`), loaded in the order listed in `index.html`. `sim.js`, `ai.js`, `campaign.js` and `songs.js` also export through `module.exports` so tests can run them in Node.

**The simulation is the centre.** `Sim.create()` returns a plain JSON state `s`; `Sim.step(s, 1/30)` advances it. All balance numbers are in `RULES` at the top of `sim.js`. Everything a player does, whether from a finger, the network or the AI, uses the same functions in `sim.js`; people's commands go through `Sim.apply(s, pid, cmd)`, which must treat its input as untrusted.

**Online play is deterministic lockstep.** Every browser runs the same simulation and only commands travel (`net.js`). One player leads and orders the commands; if they leave, the others elect a new leader. The relay knows nothing about the game. Nobody is thrown out for good: a player who has missed too much, was replaced by the computer or closed the page goes through `fall` or `resume`, asks the leader for the state (`want` in their presence), gets it as letters (`feed`, `load`) and is given their seat back by the command `me`, the reverse of `ai`. With nobody left to ask, `carry` goes on from the player's own copy, which `main.js` keeps in `localStorage`. A state from another player is checked by `sane`, because parts of it reach the page. This leads to hard rules for `sim.js` and `ai.js`:

- No `Math.random`, built-in trigonometry, `Math.hypot`, `**` or clocks. Use `Sim.rnd(s)`, `Sim.sin`, `Sim.cos`, `Sim.atan2`; `+ - * /` and `Math.sqrt` are safe.
- Terrain (`s.woods`, `s.hills`, `s.bridges`) is part of the state, listed in seat order. When picking from it, take the nearest, not the first, or seat 0 gains an edge.
- `climb` slows troops going up a hill and speeds them coming down (`RULES.hill`). Ways round (`quickest`) ignore it, because going over the top is about as quick as going round; check that again (`fights.js`) before making slopes steeper.
- Deep water is outlines: `s.coast` (empty when land fills the map) and `s.lakes`. Replace these lists, never edit them in place: `chart` and `ways` cache what follows from them. Anything that sets a position or a target needs `ashore`, and anything that sends troops at something near needs `dryWay`.
- Walls wear at dawn (`crumble`), except those that ring a base of their own side (`Sim.rings`), and never in the campaign. In the endgame all of them do.
- State must survive `JSON.stringify` and go on exactly alike afterwards, AI timers included, since it is handed to returning players: solo wars are saved to `localStorage` and the tutorial clones its state.
- New state that affects play belongs in `mark(s)`, the fingerprint players compare to detect drift, and needs a default in `fit(s)` so older saves still load.

**Teams** are played online, and in the campaign, where friends are on yours. Every player has a `team`, their own id in a free-for-all, and `s.teams` is set when there are real ones. Never write `t.o !== pid` to mean a rival: ask `Sim.ally(s, a, b)`, which is also true for the same player. Compare owners only for what stays personal (orders, housing, tray, last stand). `s.over` names one winner, so whether you won is `Sim.ally(s, s.over, ME)`. The lobby sends only the mode and each person's side; `Net.teams` works out everyone's team from that, the same in every browser. Teammates' things are edged in your colour (`mate` in `render.js`). The tutorial has no teams, so they are explained by a line in `NOTES` instead of a step.

**Duels** (two players from the start, not teams or the campaign) get the crown as well, and `fortunes` sets `p.spur`, how much faster the weaker player trains (`RULES.behind`). It is a trade: more of it keeps a duel in doubt for longer but lets the better player win less, so judge any change with `lab.js 2` and `lab.js 2 --suite skill` together, on 300 wars or more. A line in `NOTES` explains it, as there is nothing to do about it in the tutorial.

**The computer** (`ai.js`) plays by the settings in `LEVELS`. Hard is meant to win by judgement, never by extra troops: it builds under its castles (`fort`), since an extra die turns an even fight into two to one, and leaves a few at every outpost (`keep`) while there are three sides or more. `mission` turns that off in the campaign, which is balanced by itself. Judge a change to it with `lab.js 2,3,4 --suite skill --wars 200` or more, as 100 wars can be 10 points out either way, and check `--level hard` for length, because whoever picks hard meets only hard rivals.

**The endgame** (`RULES.final`) starts in `fortunes` when two sides are left and `from` days have passed, or after `late` days however many are left, so never assume two sides in it. Its morning cards hold no barracks (`cards`), or big armies grow as fast as they fall and it never ends; `s.final` is when it began, or null. It never starts in the campaign or the tutorial, which sets `s.final` itself. `sieges` schedules the siege crate, an ordinary drop of kind `siege` with its own ring (`Sim.ringOf`) and dial, and `fairSpot` places it by walking time, not distance. `p.siege` is when a player's siege power runs out. Conceding is the command `yield`, refused outside the endgame; it goes through `knockOut` and marks the player `gave`.

**Everything else reacts to events.** The simulation pushes events with `emit(s, kind, data)` into `s.ev`; `render.js` (effects, shake), `music.js` (`feed`) and `main.js` (messages, vibration, tips) read them each frame, then `main.js` empties the list. Kinds in the `BIG` set are never dropped when the list is full. These readers must never change the state, so visual-only motion lives in `render.js`, keyed by object or id.

**The look of a piece** is one entry in `PIECES` (`render.js`), used by the map, the tray and the morning cards. It must read at 20 px, in every player colour and at night, and not look like a troop (a dot) or a tree (a small triangle).

**Sound** is all synthesised. `songs.js` holds the pieces as data; `SETS` says which take turns in an ordinary war, against each campaign foe, with two players left, and in a last stand. A piece changes at the end of a phrase, usually after a new day. In `music.js`, a sound is an `accent` (played by the score, in tune and on the beat), an `fx` (a noise from a place on the map, panned and faded by the camera) or a `touch` (the player's own hand). `feed` turns events into these, and `watch` covers what has no event, such as dials filling. A new event should get a sound there. Limit frequent ones in `HUSH`. `Music.counts` in the console shows what has been heard.

**`main.js`** holds input, camera, HUD, saving and the frame loop. Solo wars are stepped there; online ones by `Net.drive`. A player's action goes through `act(cmd)`, which picks `Sim.apply` or `Net.send`. `__game` in the browser console exposes the current state, camera and view, and the tests rely on it. A new war (`survey`; not a resumed one or the tutorial) opens on the whole map and `flyHome` then zooms in on your base; until `__game.opening` is false the camera moves by itself, so a script must wait for that before it aims at the map.

**The menu** leads with one thing (`home` in `main.js`): whatever was left behind (a room, a war, a lesson), else the tutorial for a newcomer, else the campaign, and a single war once that is won. Everything else is a smaller button or a link. Rivals and difficulty are asked on a second screen (`setup`), so a script must press `#soloBtn` before `#play`. Do not add settings to the first screen; only the player's colour is there, because it counts everywhere.

**Stats** are anonymous and optional. `counted(mode, …)` in `main.js` reports a war when it starts and `finish` reports how it ended; `war` is saved with the war so a resumed one is not counted twice. `worker/stats.mjs` checks each report and writes one row per person per war to D1 (binding `STATS`, left out of `previews` on purpose; without it reports are dropped). The table is created on first use; add a new column to `MORE`, and an older table gets it with the first report that needs it. `Stats.watch` runs every frame and keeps count in `war.seen`; `away` reports how far somebody got when they leave the page, so an unfinished row says where they gave up. `lab.js --real` judges these rows by the same measures as simulated wars, so keep the meaning of dead air and the format of `story` alike in both. Never send names, room codes or anything else about a person, and keep the list in `README.md` true. `stats.js` sends nothing when `navigator.webdriver` is set, so tests do not count.

**The tutorial** (`tutorial.js`) is a small scripted map. `s.scripted` stops the crown and last stand from triggering by themselves and `nextDrop` is pushed out of reach, so steps hand these out in `enter(s)`. It is meant to cover every rule, so a new mechanic needs a step, and `lesson.js` plays them by id. Steps before the first with `part: 1` are the basics; after them the learner may leave for a war, so put a new mechanic in the second part unless nobody can play without it. Any step can be skipped: give one that changes the map a `skip(s)` that leaves it as if done. `care` stops the lesson reaching a dead end (no troops, a base taken early, a raider standing idle), and `slip` answers common mistakes. Keep an instruction to three lines on a phone, and teach by doing on the map, never with a page of text: `pace` slows a step down, `tap` gives it the taps, and `s.duel` stages a slow dice roll that `render.js` draws. It plays by itself: never ask for a tap there, or learners think every battle needs one. `basics()` is the only screen between steps. A lesson left for the menu or a reload is saved in its own slot by step id, with the map as it stood, and `relearn` returns to it without calling `enter` again; so whatever a step needs must live in `s`, as plain data. A rule met on the map also gets a line in `NOTES` (`main.js`), shown once, the first time it comes up in a real war; the step that teaches it names it in `note`, so finishers are not told twice. `prefs.learnt` and `prefs.wars` decide what the menu offers a newcomer, whose first war after the tutorial is easy.

**The rules page** (`guide.js`) is for looking things up: `PAGES` holds every rule as a short line, with numbers taken from `RULES`. A new or changed mechanic needs its line there too. `rules(on)` in `main.js` opens it over the menu or a war; a solo war waits meanwhile (`frozen`), an online one goes on, so whatever needs an answer (a morning, the end, a lost connection) closes it.

**The campaign** (`campaign.js`) is solo only: fifteen missions in one line, `MISSIONS`, each opened by the one before. It tells one story, so keep the order. People arrive one at a time and are given time before anything dramatic happens to them: the Duchess and the Magpie at the start, the Mason in `hill`, the Beekeeper in `honey`, the Major in `bridge`. You serve tea with the Duchess (`tea`), build a bridge with the Mason (`stones`) and meet everybody at the `fair`; then she takes the bridge and turns on you, and they become friends one by one (`siege`, `tower`, `orchard`, `medal`), up to her palace. Never bring in two new people at once. `BANTER` has what any two of them say when they share a map, drawn by chance once a mission (`chat`): a new character needs lines with everyone. `CAST` holds who they are, what they know of each other (the comment above it) and `lore`, one line each that changes as the story goes on. **Keep reading low**: a mission has one `quote`, one `task`, one or two rules in `how` and one line at the end (`won`), and nobody says more than about eight words on the map. `campaign.js` (test) fails a briefing over 50 words. Hint at the past in jokes and in the drawings, never in paragraphs.

A mission is an ordinary war with `s.mission = { id, … }`, saved in its own slot; `Campaign.step` runs after `AI.step`, scripts everyone but you, and ends the war by setting `s.over`. Player 0 is you, 1 is the foe (`foe`), 2 and up are friends (`pals`) on your team, or `rivals` out for themselves in `fair`; the Magpie changes sides during `siege`, so ask `ally`. It is lost when your base falls, whoever else still stands. Progress must be plain data on `s.mission`, because functions are looked up again by id after a load; what a script keeps for a friend goes in `own(s, o)`. A saved mission whose id no longer exists is ignored (`under` in `main.js`), so give a mission a new id when its map or meaning changes. A character is four things: a mind in `MINDS` (`ai.js`) and a set of pieces in `SETS` (`songs.js`), both under their id, a `trait` (`mends`, `quick`, `pace`), and a way of moving (`raid` for the Mason's marches at fixed hours, `flock` for the Magpie's bands, `swarm` for the Beekeeper, who sleeps at night, `column` for the Major's charges). `GIFTS` is what friends teach you. `speak` makes anyone talk, on the map or not, and `say` is a plain notice. Four maps come back later in the story (`valley`, `grove2`, `flood`, `ridge`): changing one changes both missions.

The map behind the briefing is the chosen mission's own (`preview` in `main.js`), standing still at its start or where the player left it: `demo` with an `s.mission` means this, not the live battle behind the other menus.

Each character also needs a face in `HEADS` (`faces.js`): built from one simple shape in flat colours with a thick ink line, like the buildings on the map. `Faces.svg(id, colour, mood)` draws it, with `calm`, `glad` and `cross` moods. It must still be recognisable at 44 px. Colours are fixed (`hue`); whoever's colour the player has taken wears `SPARE`. Several steps can run before `s.ev` is emptied, so never count events in a mission; keep counts in the state (`p.opened`). Check any balance change with `missions.js`: every mission is a gate now, so none may be much harder than its neighbours.

## Things to keep working

- `view.calm` (reduced motion) must switch off shake, slow motion, vibration and decorative movement.
- `wrangler.jsonc` needs its own bindings under `previews`, or branch builds fail.
- The relay allows about 40 new connections a minute from one address, which is why `relay.js` starts two relays.
