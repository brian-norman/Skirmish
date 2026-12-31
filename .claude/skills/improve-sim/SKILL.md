---
name: improve-sim
description: Improve Skirmish's simulation or computer players, one measured change at a time. Use when asked to make the engine faster, the rules more realistic, simpler or more fun, the AI cleverer, or wars more varied, or to tune or balance anything in src/sim or src/ai.
---

The loop: **measure, pick one weakness, try something, compare, keep or drop, check, write it down.** Nothing stays without a number. Work in the repository root.

## 1. Measure

```bash
node tools/lab/improve.ts
```

It takes a few minutes and prints one page: speed, the scorecard for two and four players, whether hard beats normal, and whether each temper is balanced and recognisable. `MISS` lines are the to-do list. What each measure means is in `tools/lab/metrics.ts`. Read `.claude/rules/measuring.md` before going on: it says how to decide.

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
| Another value for a rule | `node tools/lab/lab.ts 2,4 --set crown.lead=1.4` |
| A rule that does not exist | `node tools/lab/lab.ts 2,4 --mod idea.mjs` (see the first lines of `lab.ts`), or edit the worktree and use `--vs HEAD` |
| Doing without a rule | `--set stand.on=false`: if nothing gets worse, the game is better without it |
| A habit of the computer | a setting in `LEVELS` (`src/ai/levels.ts`), then `node tools/lab/brains.ts 2,4 --vs now --level hard --set hard.wing=0` to see what it is worth |
| Better numbers for the computer | `node tools/lab/tune.ts hard --minutes 15`, which searches by itself and prints what to keep |
| A temper | `node tools/lab/cast.ts 4 160` |
| Speed | `node tools/lab/speed.ts`, before and after |

## 4. Compare and decide

```bash
node tools/lab/improve.ts --vs origin/main
```

- Decide by *How to decide* in `.claude/rules/measuring.md`.
- `same?` is not a win. Play more wars, or drop the idea. Do not try twenty things and keep the one that got lucky.
- A stronger computer is only an improvement if the scorecard holds.
- Tell the user about a dropped idea and its numbers. Do not write it down in the repository.

## 5. Check

- Only faster: `node tools/lab/same.ts` must say every war came out the same. If it cannot be exact, `improve.ts --vs` must say `same?` throughout.
- Always: the `verify` skill.
- New state must survive JSON, be in `mark(s)` if it affects play, and use only `Sim.rnd`, `Sim.sin` and friends. `npx vitest run exact properties` catches most mistakes.

## 6. Write it down

A changed rule needs its line corrected wherever it is told: `src/guide/pages.ts`, `src/coach/`, `NOTES` in `src/main/note-list.ts` and its page in `.claude/rules/`. A new one needs everything under *Adding a mechanic* in `CLAUDE.md`. Then look at it in the real game with the `run-skirmish` skill: the lab can show that a change does harm, but only playing shows that it is fun.

Commit one idea at a time, with its numbers in the message.

## Habits that help

- **Time a speed-up** on the same wars, with the same AI, before and after.
- **Check that a comparison ties with itself:** `brains.ts --vs now` without `--set` must say exactly 1.00×.
- **Look before tuning.** Watch what the computer does in one staged scene (`test/unit/fights/`), or in a war that shows the problem.
- **When something new works,** switch the older habits off one at a time: two cures for one illness can hurt each other.
- **Test what people really meet:** the same levels, tempers and numbers of players as in a real war.
