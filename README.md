# Skirmish

The game calls itself Terminus on screen. A minimalist real-time war game. Plain HTML, CSS and JavaScript with no build step: open `index.html`.

| File | Job |
| --- | --- |
| `sim.js` | The whole game as plain data plus `step()`. No DOM. All balance numbers are in `RULES` at the top |
| `ai.js` | Rival players. Uses the same commands a person has |
| `render.js` | Draws a state to a canvas |
| `main.js` | Input, camera, menus, room screen, saving |
| `music.js` | The generative score |
| `tutorial.js` | Practice map and its eight steps |
| `net.js` | Online rooms. Every player runs the same simulation and only commands are sent, over the artifact `room` capability |

`sim.js` and `ai.js` must stay exactly repeatable for online play: no `Math.random`, `Math.sin` and friends, `**` or clocks. Use `Sim.rnd`, `Sim.sin`, `Sim.cos`, `Sim.atan2`.

In `RULES`: X is `barracks.spawnHours`, Y is `captureHours`, Z is `wall.hp`. Set `river.on` or `neutrals` to `false` to drop those.
To add a building, add it to `RULES` and `blockedAt` handles the rest of placement; give it a shape in `render.js` and a card in `KIT` in `main.js`.

    node test/balance.js 4 normal   # AI-only games: length, winners, speed
    node test/bias.js               # is any seat or side favoured?
    node test/idle.js               # how long does a player who does nothing last?
    node test/exact.js              # repeatable maths, and bad commands are ignored
    node test/music.js              # loudness, clipping, cost
    node test/lesson.js shots       # plays the tutorial
    node test/net.js shots          # several players in one stand-in room
    node test/play.js shots         # real browser, mouse and touch (needs Playwright and an existing shots/ folder)
