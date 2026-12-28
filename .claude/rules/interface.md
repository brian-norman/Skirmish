---
paths:
  - "public/main.js"
  - "public/guide.js"
  - "public/index.html"
  - "public/style.css"
  - "test/play.js"
  - "test/feel.js"
---

# Input, menus and the rules page

`main.js` holds input, camera, HUD, saving and the frame loop. Solo wars are stepped there; online ones by `Net.drive`.

## Playing

- A player's action goes through `act(cmd)`, which picks `Sim.apply` or `Net.send`.
- The tray lets go of a piece once it is placed, and of walls after one line (`layWalls`), so that nobody builds when they meant to pick up troops. Select all, or a tap on troops, puts walls away too.
- A new war opens on the whole map (`survey`), and `flyHome` then zooms in on your base. A resumed one, the first war and the practice map do not.
- `__game` in the browser console exposes the current state, camera and view, and the tests rely on it. Until `__game.opening` is false the camera moves by itself, so a script must wait for that before it aims at the map.
- Solo wars are saved to `localStorage`, with a slot for each kind (`slot`).

## The menu

- It leads with one thing (`home`): whatever was left behind (a room, a war, a lesson), else the first war for a newcomer, else the campaign, and a single war once that is won. Everything else is a smaller button or a link.
- Rivals and difficulty are asked on a second screen (`setup`), so a script must press `#soloBtn` before `#play`.
- Do not add settings to the first screen. Only the player's colour is there, because it counts everywhere.
- The map behind a mission's briefing is that mission's own (`preview`), standing still at its start or where the player left it. `demo` with an `s.mission` means this, not the live battle behind the other menus.

## The rules page

- `guide.js` is for looking things up. `PAGES` holds what a player can act on, in short lines, with numbers taken from `RULES`.
- **It has a limit** (`WORDS`, checked by `play.js`), because it once ran to eight screens on a phone. A new mechanic needs its line there, and something else has to get shorter or go.
- Leave out what players see for themselves, cannot act on, or are told when it happens.
- `rules(on)` opens it over the menu or a war. A solo war waits meanwhile (`frozen`) and an online one goes on, so whatever needs an answer (a morning, the end, a lost connection) closes it.

## Notes

A rule met on the map gets a line in `NOTES`, shown once, the first time it comes up in a real war.
