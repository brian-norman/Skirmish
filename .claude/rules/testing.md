---
paths:
  - "test/**"
---

# Testing

The first lines of each script say what it checks and what it takes. Those that need a browser `require('playwright')`, which is not in `package.json`.

- **Exit codes:** the checks print `ok` / `FAIL` lines and exit non-zero on failure. `lab` (except `lab.js check`), `balance`, `bias`, `fair`, `idle`, `brains`, `speed`, `tune` and `improve` only print numbers to judge, so exit code 0 from them says nothing.
- **`fights.js`** can try other rule values without editing them: `SET=charge.run=60,troop.turn=2 node test/fights.js`.
- **`same.js`** will show a difference in a mission whose map, words or push changed. The ordinary wars must have none.
- **`missions.js`** takes seconds for one mission and four minutes for all of them.
- **`net.js`** lists its cases in `cases`. They use `room.js`, a deliberately slow and lossy stand-in for the relay. `RELAY=https://…` can also be the live site.

## Driving the page

- `__game` in the browser exposes the current state, camera and view.
- Until `__game.opening` is false the camera moves by itself, so wait for that before aiming at the map.
- The menu asks for rivals and difficulty on a second screen, so press `#soloBtn` before `#play`.

## Judging a change to the rules

- Use `lab.js`, and decide by *How to decide* in `test/METRICS.md`. Do not compare rules with `balance.js`, which stops at a time limit.
- *Many ways to win* there says how to add a plan to `strategies.js`, and what to doubt about its result.
