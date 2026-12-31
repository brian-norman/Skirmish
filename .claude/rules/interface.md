---
paths:
  - "src/main.ts"
  - "src/main/**"
  - "src/guide.ts"
  - "index.html"
  - "src/style.css"
  - "test/unit/elements.test.ts"
  - "test/pages/play.test.ts"
  - "test/pages/feel.test.ts"
---

# Input, menus and the rules page

`main.ts` also holds the page's side of other parts. Read their page before changing these:

| In `main.ts` | Page |
| --- | --- |
| `counted`, `finish`, `away`, `war` | [stats](stats.md) |
| `advise`, `relearn`, `note`, `NOTES` | [learning](learning.md) |
| `under`, `preview`, `prefs.form` | [campaign](campaign.md) |
| `saveRoom`, `Net.drive` | [online](online.md) |

## Types

- `src/main/types.ts` says what `main.ts` remembers, and what it keeps in the browser (`Saves`). Old browsers still hold those saves, so names there cannot change.
- `$('id')` only takes ids from `ELEMENTS` (`src/main/elements.ts`) and knows what each element is. A new element with an id needs its line there, and `elements.test.ts` compares the list with `index.html`.

## Playing

- A player's action goes through `act(cmd)`, which picks `Sim.apply` or `Net.send`. Solo wars are stepped in `main.ts`, online ones by `Net.drive`.
- The tray lets go of a piece once it is placed, and of walls after one line (`layWalls`). Select all, or a tap on troops, puts walls away too.
- A line of walls joins what is near its beginning and its end (`joint`), measured on the screen so that it works zoomed out. The plan the player sees must be exactly what the rules will build, so check each piece against those before it (`wallBlockedAt`'s `also`).
- A new war opens on the whole map (`survey`), and `flyHome` then zooms in on your base. A resumed one, the first war and the practice map do not.
- The tests rely on `__game`, which exposes the current state, camera and view.
- Solo wars are saved to `localStorage`, with a slot for each kind (`slot`).
- `NOTES` has a line for each rule met on the map, shown once, the first time it comes up in a real war.

## The menu

- It leads with one thing (`home`), and everything else is a smaller button or a link.
- Do not add settings to the first screen: rivals and difficulty are asked on a second one (`setup`). Only the player's colour is there, because it counts everywhere.

## The rules page

- `guide.ts` is for looking things up. `PAGES` holds what a player can act on, in short lines, with numbers taken from `RULES`.
- **It has a limit** (`WORDS`, checked by `play.test.ts`), so that it stays quick to read on a phone. For a new line, something else has to get shorter or go.
- Leave out what players see for themselves, cannot act on, or are told when it happens.
- A solo war waits while it is open (`frozen`) and an online one goes on, so whatever needs an answer (a morning, the end, a lost connection) closes it.

## The page itself

`main.ts` ends with `gameStarted`, which tells the script `freshness` in `index.html` that everything ran. Without that call the page loads itself again, and without that script the build fails.
