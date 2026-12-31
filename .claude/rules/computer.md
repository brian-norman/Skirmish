---
paths:
  - "src/ai.ts"
  - "src/ai/**"
  - "tools/lab/brains.js"
  - "tools/lab/cast.js"
  - "test/wars/cast.test.ts"
  - "tools/lab/tune.js"
---

# The computer players

`src/ai/types.ts` says what each setting of `LEVELS`, `MINDS` and `TEMPERS` does.

## Playing well

- **Hard wins by judgement, never by extra troops.** It builds under its castles (`fort`), since an extra die turns an even fight into two to one.
- **Thinking often is no advantage by itself.** Whatever `command` decides from who is *there*, and not from who is on the way, it orders again at every thought, so a faster thinker wastes more. `tally` is for that, and a new kind of order needs the same check.
- **Rules of the simulation that catch out orders:** meet a wagon where `Sim.whither` says it will be, never at `d.x`; ask `dryWay` before sending troops at something near; and never assume two sides are left in the endgame.

## Judging a change

- Use `lab.js 2,3,4 --suite skill --wars 200` or more: 100 wars can be 10 points out either way.
- Check `--level hard` for length, because whoever picks hard meets only hard rivals.

- **Normal belongs halfway between easy and hard, for a person.** Tempers multiply the level, so a low `guard` or a high `share` there turns some of them into hard rivals. Judge it by someone patient who builds up and then strikes in force, and with two rivals or more: a rival who swallows the others is what beats people.
- **The campaign has its own numbers** (`FOES`), so that changing normal does not change it. `node tools/lab/same.js` must find every mission the same.

## Tempers

- **Each needs something of its own to do:** `lay` builds; `first`, `act` and `raids` give orders. `cast.js` checks that a person could tell it from the others.
- `is` and `way` are shown to the player: at the start, when they tap a colour (`nature` in `main.ts`), and in the rules.
