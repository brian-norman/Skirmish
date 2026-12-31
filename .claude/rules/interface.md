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

`main.js` also holds the page's side of other parts. Read their page before changing these:

| In `main.js` | Page |
| --- | --- |
| `counted`, `finish`, `away`, `war` | [stats](stats.md) |
| `advise`, `relearn`, `note`, `NOTES` | [learning](learning.md) |
| `under`, `preview`, `prefs.form` | [campaign](campaign.md) |
| `saveRoom`, `Net.drive` | [online](online.md) |
| `watch`, `attend`, `direct`, `curtain`, `ME === EYE` | [watching](watching.md) |

## Playing

- A player's action goes through `act(cmd)`, which picks `Sim.apply` or `Net.send`. Solo wars are stepped in `main.js`, online ones by `Net.drive`.
- The tray lets go of a piece once it is placed, and of walls after one line (`layWalls`). Select all, or a tap on troops, puts walls away too.
- A tank that was just picked is put in hand at once (`garage`), as it needs a base chosen. An order to troops goes before it, and it then waits in the tray.
- A tap picks up a tank by itself, or a bunch without its tanks, since they are so much slower. Holding picks up both.
- **A tank gets one order: where to stand.** It aims by itself, so nothing may suggest that the player does. Drag it there, or pick it up and tap the place. `park` works out where its copy stands, and letting go must send it exactly there.
- A line of walls joins what is near its beginning and its end (`joint`), measured on the screen so that it works zoomed out. The plan the player sees must be exactly what the rules will build, so check each piece against those before it (`wallBlockedAt`'s `also`).
- A new war opens on the whole map (`survey`), and `flyHome` then zooms in on your base. A resumed one, the first war and the practice map do not.
- The tests rely on `__game`, which exposes the current state, camera and view.
- Solo wars are saved to `localStorage`, with a slot for each kind (`slot`).
- `NOTES` has a line for each rule met on the map, shown once, the first time it comes up in a real war.

## The menu

- It leads with one thing (`home`), and everything else is a smaller button or a link.
- Do not add settings to the first screen: rivals and difficulty are asked on a second one (`setup`). Only the player's colour is there, because it counts everywhere.

## The rules page

- `guide.js` is for looking things up. `PAGES` holds what a player can act on, in short lines, with numbers taken from `RULES`.
- **It has a limit** (`WORDS`, checked by `play.js`), so that it stays quick to read on a phone. For a new line, something else has to get shorter or go.
- Leave out what players see for themselves, cannot act on, or are told when it happens.
- A solo war waits while it is open (`frozen`) and an online one goes on, so whatever needs an answer (a morning, the end, a lost connection) closes it.

## The page itself

Keep `const mine = ''` in `index.html`, or the build fails.
