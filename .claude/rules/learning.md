---
paths:
  - "public/coach.js"
  - "public/tutorial.js"
  - "test/first.js"
  - "test/lesson.js"
---

# Learning to play

`prefs.learnt` is 1 once the basics of the first war are over, and 2 after the practice map. In both, keep an instruction to three lines on a phone.

## The first war (`coach.js`)

This is how people learn. An earlier tutorial of twenty-five steps was too long and boring to sit through, so keep this a real war with little talk.

**What it is**
- An ordinary easy duel on a hand-made map (turned upright on a phone), with `s.coach` set. It is saved in its own slot and counted as mode `first`.
- Progress must be plain data in `s.coach`. `advise` in `main.js` shows the card, and what it only needs for showing is in `coach`.

**What it says**
- Five `BASICS` come first, while the rival sleeps and the first morning waits (`Coach.step`). Do not add a sixth.
- Then the war is real, and `CUES` come up one at a time, only when there is something to use them on. Each is a single thing to do now, with seconds of quiet between them.
- A new mechanic gets a cue if a first war is likely to meet it, and otherwise a line in `NOTES`. `note` on a cue names the line it replaces, so nobody is told twice.

**The rival** has the mind `novice` and never sets out by itself. It pays one visit a day that `Coach.step` sends, a little bigger each time, and trains at a `pace` of 0.85.

**Following the coach must win**
- `first.js` plays a bot that does just what it is told, which should win most wars, while doing nothing loses. Run it after every change to a cue: advice that is right by itself can still lose the war by leaving the base empty.
- `attack` waits until `strong` says that sending everyone would take the base, not just until you have more troops. `first.js` tries it each time, and three in four must fall. Until then `rob`, `grey` and `siege` give something to do.

## The practice map (`tutorial.js`)

Optional: twelve tactics on a small scripted map, one step each, for whoever wants them.

**How a step works**
- `s.scripted` stops the crown and last stand from triggering by themselves, and `nextDrop` is pushed out of reach, so steps hand these out in `enter(s)`.
- Any step can be skipped. Give one that changes the map a `skip(s)` that leaves it as if done.
- `care` stops the lesson reaching a dead end (no troops, a base taken early, a raider standing idle). `Coach.slip` answers common mistakes, here and in the first war.
- The step that teaches a rule names its line in `NOTES` with `note`, so finishers are not told twice.

**How it teaches**
- By doing, on the map, never with a page of text. `pace` slows a step down, and `s.duel` stages a slow dice roll that `render.js` draws.
- That roll plays by itself (`still`). Never ask for a tap there, or learners think every battle needs one.

**Leaving and coming back**
- A lesson left for the menu or a reload is saved in its own slot by step id, with the map as it stood. `relearn` returns to it without calling `enter` again, so whatever a step needs must live in `s`, as plain data.

`lesson.js` plays the steps by id.
