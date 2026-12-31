---
paths:
  - "src/main.ts"
  - "src/main/**"
  - "src/guide.ts"
  - "src/guide/**"
  - "src/debug.ts"
  - "index.html"
  - "src/style.css"
  - "public/**"
  - "test/unit/main/**"
  - "test/unit/guide/**"
  - "test/unit/elements.test.ts"
  - "test/pages/play.test.ts"
  - "test/pages/play/**"
  - "test/pages/feel.test.ts"
  - "test/pages/walls.test.ts"
  - "test/pages/walls/**"
---

# Input, menus and the rules page

`src/main.ts` only starts everything, in an order that its comment explains. Each file in `src/main/` looks after one thing on the page, and its first lines say which.

- **What can be worked out without the page is worked out in files that load in Node:** the words (`*-words.ts`), `wall-plan.ts`, `camera-maths.ts`, `save-format.ts`, `menu-choices.ts` and others. Those with rules in them have tests in `test/unit/main/`. The file that touches the page calls them, so put a new rule or sentence there, not in a click handler.
- What the page keeps in mind is in `src/main/state.ts`.

`src/main/` also holds the page's side of other parts. Read their page before changing these:

| In `src/main/` | Page |
| --- | --- |
| `countWar` (`war.ts`), `closeBooks` (`end-screen.ts`), `leaving.ts`, `session.warStats` | [stats](stats.md) |
| `first-war.ts`, `lesson-card.ts`, `practice.ts`, `note-list.ts`, `tips.ts` | [learning](learning.md) |
| `campaign-screen.ts`, `mission-list.ts`, `usableMission` (`save-format.ts`), `prefs.form` | [campaign](campaign.md) |
| `online-war.ts`, `lobby.ts`, `saveOnlineWar` (`saves.ts`) | [online](online.md) |

## Types

- `src/main/types.ts` says what the page remembers, and what it keeps in the browser (`Saves`). Old browsers still hold those saves, so names there cannot change.
- `$('id')` only takes ids from `ELEMENTS` (`src/main/elements.ts`) and knows what each element is. A new element with an id needs its line there, and a test compares the list with `index.html`.

## Playing

- A player's action goes through `giveCommand(cmd)`, which picks `Sim.apply` or `Net.send`. Solo wars are stepped by `passTime` (`war-time.ts`), online ones by `Net.drive`.
- The tray lets go of a piece once it is placed, and of walls after one line (`layWalls`). Select all, or a tap on troops, puts walls away too.
- A line of walls joins what is near its beginning and its end (`findJoint`), measured on the screen so that it works zoomed out. The plan the player sees (`planWalls`) must be exactly what the rules will build, so check each piece against those before it (`wallBlockedAt`'s `also`).
- A new war opens on the whole map (`openOnWholeMap`), and `flyHome` then zooms in on your base. A resumed one, the first war and the practice map do not.
- The tests rely on `__game`, which exposes the current state, camera and view.
- Solo wars are saved to `localStorage`, with a slot for each kind (`saveKeyOf`).
- `NOTES` (`note-list.ts`) has a line for each rule met on the map, shown once, the first time it comes up in a real war.

## The menu

- It leads with one thing (`menuChoices`), and everything else is a smaller button or a link.
- Do not add settings to the first screen: rivals and difficulty are asked on a second one (`toggleSetup`). Only the player's colour is there, because it counts everywhere.

## The rules page

- It is for looking things up. `PAGES` (`src/guide/pages.ts`) holds what a player can act on, in short lines, with numbers taken from `RULES`.
- **It has a limit** (`WORDS`, checked in `test/unit/guide/`), so that it stays quick to read on a phone. For a new line, something else has to get shorter or go.
- Leave out what players see for themselves, cannot act on, or are told when it happens.
- A solo war waits while it is open (`isMapFrozen`) and an online one goes on, so whatever needs an answer (a morning, the end, a lost connection) closes it.

## The page itself

`src/main.ts` ends with `gameStarted`, which tells the script `freshness` in `index.html` that everything ran. Without that call the page loads itself again, and without that script the build fails.
