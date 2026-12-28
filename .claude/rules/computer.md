---
paths:
  - "public/ai.js"
  - "test/brains.js"
  - "test/cast.js"
  - "test/tune.js"
  - "test/strategies.js"
---

# The computer players

They play by the settings in `LEVELS`.

## Playing well

- **Hard wins by judgement, never by extra troops.** It builds under its castles (`fort`), since an extra die turns an even fight into two to one, and leaves a few at every outpost (`keep`) while there are three sides or more.
- **Thinking often is no advantage by itself.** Whatever `command` decides from who is *there*, and not from who is on the way, it orders again at every thought, and a faster thinker then wastes more. That is what `tally` is for, so a new kind of order needs the same check.
- **Feeding troops into a crowd one squad at a time can stop a war from ending:** a siege crate that everyone keeps fighting over is never opened, and no other comes.
- `mission` turns all of this off in the campaign, which is balanced by itself.

## Judging a change

- Use `lab.js 2,3,4 --suite skill --wars 200` or more: 100 wars can be 10 points out either way.
- Check `--level hard` for length, because whoever picks hard meets only hard rivals.

## Tempers

Tempers (`TEMPERS`) make every ordinary war a different cast. `cast` deals each computer one nobody else at the table has, kept in `p.temper`.

- **Each has something of its own to do:** `lay` builds; `first`, `act` and `raids` give orders. Scaled numbers alone cannot be told apart, and `cast.js` checks that.
- `is` and `way` are shown to the player at the start, when they tap a colour (`nature` in `main.js`), and in the rules.
- Whoever has a `mind` (campaign, strategies) has no temper, unless that mind is a whole level, as the hard player in `--suite skill` is.
- All the habits in `PLAIN` are off in the campaign's scripted missions and the first war, which were balanced without them.
- Attacks under way are plain data in `p.plans`. `p.grudge` is who last took something from them.
