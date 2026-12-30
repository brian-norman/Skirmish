---
paths:
  - "public/coach.js"
  - "public/tutorial.js"
  - "test/first.js"
  - "test/lesson.js"
---

# Learning to play

The comments in `coach.js` and `tutorial.js` say how each works. In both, keep an instruction to three lines on a phone.

**Time to read:** an instruction goes as soon as it is followed, but a card with nothing to tap (no `mark`) stays until there was time to read it (`toRead` in `main.js`), and holds back the next step or prompt. So give a line that explains no `mark`, and an instruction one. In the first war, a card with `next` or `still` waits for its button instead.

**Waiting:** while a card asks for something (a `mark`, or a `tray` in the first war) the war stands still until the player gives an order or waves it away (`waits` in `main.js`). Never let a step or cue with a `mark` depend on time passing before the learner acts.

## The first war (`coach.js`)

This is how people learn, and many have never played anything like it. Keep it a real war with little talk, and calm: one new thing at a time, at the learner's pace.

- **One thing per card:** an instruction only instructs. Praise and reasons go in the step's `well`, which waits for Next.
- **The screen** (`Coach.screen`) shows a button or a number only once it is needed. Something new on it needs its place there.
- **The finger** (`point` in `main.js`) acts out the next move, at once in the basics and later only for somebody who hesitates.
- **Nothing twice:** news that a prompt or a `NOTES` line already covers stays quiet in the first war (`report` in `main.js`).
- **Basics:** do not add a sixth to `BASICS`.
- **Cues:** each is a single thing to do now, when there is something to use it on. `note` on a cue names the line in `NOTES` it replaces, so nobody is told twice.
- **The page's side:** `advise` in `main.js` shows the card. What it only needs for showing is in `coach`, and progress is plain data in `s.coach`.
- **The rival** never sets out by itself. `Coach.step` sends its visits.
- **Following the coach must win.** `first.js` plays a bot that does just what it is told, which should win most wars, while doing nothing loses. Run it after every change to a cue: advice that is right by itself can still lose the war by leaving the base empty.
- **`attack` waits until `strong`** says that sending everyone would take the base, not just until you have more troops. `first.js` tries it each time. Until then `rob`, `grey` and `siege` give something to do.

## The practice map (`tutorial.js`)

Optional: tactics on a small scripted map, one step each.

- **Teach by doing,** on the map, never with a page of text. Never ask for a tap during the slow dice roll (`s.duel`), or learners think every battle needs one.
- **`s.scripted`** stops the crown and last stand from triggering by themselves, and `nextDrop` is pushed out of reach, so steps hand these out in `enter(s)`.
- **Skipping:** give a step that changes the map a `skip(s)` that leaves it as if done.
- **Mistakes:** `care` stops the lesson reaching a dead end (no troops, a base taken early, a raider standing idle). `Coach.slip` answers common ones, here and in the first war.
- **`note`** on the step that teaches a rule names its line in `NOTES`.
- **Coming back:** a lesson is saved in its own slot by step id, with the map as it stood. `relearn` returns to it without calling `enter` again, so whatever a step needs must live in `s`, as plain data.
