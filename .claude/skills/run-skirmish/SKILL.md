---
name: run-skirmish
description: Run, play and screenshot the Skirmish game. Use when asked to start or launch Skirmish, take a screenshot of it, try a change in the real game, play it on a phone-size screen, test an online room with several players, or run its tests.
---

Skirmish is a browser game with no build step. Play it with `.claude/skills/run-skirmish/driver.js`, which serves `public/`, opens headless Chromium and reads one command per line. It uses real mouse input, or real touches with `--phone`.

Paths are relative to the repository root.

## Setup

Node 22, and Playwright with its Chromium. In Claude Code cloud sessions both are already there, so do not install Playwright. Only `--rooms`, `npm run dev`, `test/relay.js` and `test/stats.js` need this, and so does `npm test`, which runs both:

```bash
npm ci
```

## Run (agent path)

```bash
node .claude/skills/run-skirmish/driver.js --out /tmp/skirmish-shots <<'END'
play 3 normal 42
hold base
tap base+90,-90
wait 0.4
ss sent
build barracks
skip 60
click #t-wall
drag base+200,-60 base+200,90
look base
ss later
state
END
```

Each command is echoed with its result, and screenshots print their full path. **Look at the screenshots.** The exit code is 1 if a command printed `FAIL` or the page threw an error; later commands still run.

Flags: `--phone` (iPhone 13, touch), `--dark`, `--calm` (reduced motion), `--rooms` (real relay, below), `--url URL` (another copy, such as the live site), `--out DIR`.

| Command | What it does |
| --- | --- |
| `play [rivals] [easy\|normal\|hard] [seed]` | Starts a war from the menu. With a seed the map is the same every time |
| `mission [crates\|posts\|tea\|hill\|stones\|honey\|parcels\|king\|bridge\|siege\|pantry\|tower\|orchard\|mail\|parade\|medal\|crowning\|hammer\|masterpiece\|friday] [level] [seed]` | Starts a campaign mission directly, locked or not |
| `hold SPOT [seconds]` | Press and hold to gather troops; prints how many |
| `tap SPOT` | Sends the selected troops, or picks up a bunch if none are selected |
| `drag SPOT SPOT` | Pans the map, or draws one line of walls after `click #t-wall` (click it again for the next) |
| `build barracks\|castle\|strike [SPOT]` | Drags the piece out of the tray. Without a spot it takes the nearest legal ground |
| `look SPOT [zoom]` | Moves the camera; spots must be on screen before you touch them |
| `skip SECONDS` | Runs the war ahead at once. A day is 45 s; mornings take the first card |
| `state` | Day, tray, and everyone's troops and buildings |
| `ss [name]` | Screenshot |
| `eval JS`, `until JS` | Evaluate, or wait up to 30 s for something to be true. `__game.s` is the state, `__game.cam` the camera |
| `click CSS`, `key K`, `wait SECONDS`, `errors` | As they sound |

A `SPOT` is `base`, `enemy` (nearest rival base), either with an offset in map units (`base+60,-20`), `@900,500` on the map, or `640,400` in screen pixels.

### Online rooms

`--rooms` starts the real relay locally. `as NAME` switches to, or opens, another player in their own browser.

```bash
node .claude/skills/run-skirmish/driver.js --rooms --out /tmp/skirmish-shots <<'END'
host Ana
as b
join
as a
ss lobby
start
hold base
tap base+80,-80
as b
wait 1
ss war
state
END
```

`join` uses the code from `host`; `join ABCD` types another one. `watch` comes in as a screen without a seat, which no button in the game does, before `start` or after it.

### Rules only, no browser

Changes to `sim.js` and `ai.js` can be tried straight in Node:

```bash
node -e "
const Sim = require('./public/sim.js'), AI = require('./public/ai.js');
const s = Sim.create({ players: 4, seed: 42, human: false });
while (s.over === null && s.t < 300) { s.ev.length = 0; Sim.step(s, 1 / 30); AI.step(s, 1 / 30, 'normal'); }
console.log('day', s.day + 1, 'troops', s.players.map(p => Sim.troopCount(s, p.id)).join(' '));"
```

## Run (human path)

`npm run dev`, then open http://localhost:8787. It includes online rooms and runs until stopped.

## Test

The `verify` skill runs the tests a change needs. After editing `sim.js` or `ai.js`, always run the quick check that the simulation still repeats exactly:

```bash
node test/exact.js
```

## Gotchas

- **Playwright is installed globally and found through `NODE_PATH`.** `require` honours that and `import` does not, so keep scripts here CommonJS.
- **Your seat does nothing unless you play it.** After a few hundred skipped seconds you have usually lost and the end screen covers everything. To see a late war, use `easy`, skip less, or build something first.
- **On touch, a dragged piece floats 56 px above the finger** so it can be seen. `build` allows for that; a hand-written `drag` from the tray has to add it.
- **`skip` is refused online**, because stepping one browser alone puts it out of step with the others.
- **`main.js` keeps its variables private.** Only `__game`, and globals such as `Sim`, `RULES` and `Net`, can be reached from `eval`.
- **A solo war stops while a morning choice or a popup is open.** If time seems stuck, take a screenshot.

## Troubleshooting

- **`SPOT is at … off it. Use look first`**: the camera is elsewhere, so `look` there. If it says `under "…"`, a button or popup is in the way.
- **`castle was not built: none left in the tray?`**: you start with one barracks and no castle. `skip 50` to reach the next morning, and check the tray with `state`.
- **`Executable doesn't exist at …/ms-playwright/…`**: the shell lost its environment. In cloud sessions, `export PLAYWRIGHT_BROWSERS_PATH=/opt/pw-browsers NODE_PATH=/usr/local/lib/node_modules_global`; do not download another browser.
- **`workers.cloudflare.com` refused by the proxy, or a long undici stack trace, when the relay starts**: harmless. Wrangler is trying to phone home and the relay works anyway.
