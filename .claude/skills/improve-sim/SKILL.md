---
name: improve-sim
description: Improve Skirmish's simulation or computer players, one measured change at a time. Use when asked to make the engine faster, the rules more realistic, simpler or more fun, the AI cleverer, or wars more varied, or to tune or balance anything in sim.js or ai.js.
---

The loop: **measure, pick one weakness, try something, compare, keep or drop, check, write it down.** Ideas that sound right are often wrong here, so nothing stays without a number. Work in the repository root.

## 1. Measure

```bash
node test/improve.js
```

It takes a few minutes and prints one page: speed, the scorecard for two and four players, whether hard beats normal, and whether each temper is balanced and recognisable. `MISS` lines are the to-do list. What each measure means, and how to decide, is in `test/METRICS.md`.

## 2. Pick one weakness

Take the worst `MISS`, or what the user asked for. Say in a sentence why it happens before changing anything: read the *DAY BY DAY* table, or write a short throwaway script that counts what the players do.

Order of preference: a better habit for the computer, then a simpler rule, then another number for a rule, and only then a new rule. A new rule must be explained to people, so it has to earn more.

## 3. Try it where it cannot disturb anything

Long runs read the files as they go, so do not edit them meanwhile. Use a second worktree:

```bash
git worktree add --detach /tmp/try HEAD
```

| Idea | Try it with |
| --- | --- |
| Another value for a rule | `node test/lab.js 2,4 --set crown.lead=1.4` |
| A rule that does not exist | `node test/lab.js 2,4 --mod idea.js` (see METRICS.md), or edit the worktree and use `--vs HEAD` |
| No longer having a rule | `--set stand.on=false`: if nothing gets worse, the game is better without it |
| A habit of the computer | a setting in `LEVELS`, then `node test/brains.js 2,4 --vs now --level hard --set hard.wing=0` to see what it is worth |
| Better numbers for the computer | `node test/tune.js hard --minutes 15`, which searches by itself and prints what to keep |
| A temper | `node test/cast.js 4 160` |
| Speed | `node test/speed.js`, before and after |

## 4. Compare and decide

```bash
node test/improve.js --vs origin/main
```

- Keep a change that clearly raises *In doubt*, *Days with a twist* or *Rivals apart*, clearly lowers none of the three, and pushes nothing out of its aim.
- Repeat a `WORSE` on more wars before it kills an idea: about every second report has a false `BETTER` or `WORSE`.
- `same?` is not a win. Play more wars, or drop the idea. Do not try twenty things and keep the one that got lucky: repeat a find on more wars before believing it.
- A stronger computer is only an improvement if the scorecard holds.
- Dropped ideas are results. Put them in *Tried and dropped* in `test/METRICS.md`, so nobody tries them again.

## 5. Check

- Only faster: `node test/same.js` must say every war came out the same. If it cannot be exact, `improve.js --vs` must say `same?` throughout.
- Always: `npm test`, `node test/fights.js`, and the table in `CLAUDE.md` for what else the change touches.
- Any change to `sim.js`: `node test/missions.js` (every mission can still be won, and lost) and `node test/first.js <dir>` (following the coach still wins). `same.js` tells whether the campaign was touched at all.
- New state must survive JSON, be in `mark(s)` if it affects play, and use only `Sim.rnd`, `Sim.sin` and friends. `exact.js` catches most mistakes.

## 6. Write it down

A changed rule needs its line in `guide.js` and, if a first war meets it, `coach.js` or `NOTES` in `main.js`. Correct its page in `.claude/rules/` if that says otherwise. A new one also needs a strategy (`test/strategies.js`). Then look at it in the real game with the `run-skirmish` skill: the lab can show that a change does harm, but only playing shows that it is fun.

Commit one idea at a time, with its numbers in the message.

## Traps met before

- **An obvious speed-up can be slower.** Marking which teams are near each square cost more than it saved. Time the same wars, with the same AI, before and after.
- **An obviously cleverer habit can lose.** Gathering before an attack, and defending against marches seen from afar, both lost clearly: tempo matters more here.
- **A comparison must tie with itself.** Check that `brains.js --vs now` without `--set` says exactly 1.00×.
- **More orders are not better play.** The hard computer thought three times as often as normal and won no more, because it sent help again and again to the same place. Look at what it does in one staged scene (`fights.js`) before tuning numbers.
- **The first explanation may be wrong.** Wars that never ended looked like the fault of endless raids. Mostly it was one siege crate everybody kept fighting over. Look at a war that shows the problem.
- **Two cures for one illness can hurt each other.** When something new works, switch the older habits off one at a time.
- **Test what people really meet.** `--suite skill` once gave the hard player no temper and its rivals one, which no real war does.
- **Different numbers are not different characters.** The first tempers only scaled settings, and `cast.js` could not tell them apart. Each needs something of its own to do.
