---
paths:
  - "public/director.js"
  - "public/booth.js"
  - "test/watch.js"
---

# Watching a war

Watching is for a **player who is out** and stays to see the rest. The code can also show a war on a **screen** without a seat (`Net.watch`), but nothing on the page leads there: only tests and `driver.js` use it. For both, the director moves the camera and two commentators talk. In `main.js`, `tv` is set for as long as that lasts, and `ME === EYE` only on a screen.

## The camera (`director.js`)

- **It is there before things happen**, because a copy of the war (`scout`) runs `AHEAD` seconds in front of it, a bit in every frame. The copy gets no orders that nobody has given yet, so it is a good guess and no more: what it foresees moves the camera, and only what has really happened is reported as a fact.
- The copy shares the terrain with the real war and nothing else. Whatever else the state gains is copied by itself.
- `big` and `SMALL` say what an event is worth. `node test/watch.js` measures whether falls and captured bases are in the picture two seconds early.
- It must be called before `main.js` empties `s.ev`.
- It leaves some country round every fight, holds a shot for a while (`LEAST`) and tires of it later (`BORED`). With reduced motion it cuts instead of flying.
- Whoever moves the map gets it for some seconds (`FREE`), and a button gives it back sooner.

## Secrets

A screen stands where the players can see it. So troops in a forest that no rival can see are not drawn there (`lurkers`, `view.lurk`), nor does the camera or a commentator give them away. A player who is out sees everything, on a device of their own.

## The commentators (`booth.js`)

- They are the campaign's characters, and must sound like it: read their `lore` and lines in `campaign.js` before writing any. They comment on players, whose names and pronouns are anybody's, so use names and never "he" or "she".
- The director hands over beats, and `LINES` has a few lines for each kind from each of the six. A new kind needs lines from all of them, and `test/watch.js` checks that.
- Some ten words at most. People look at the map, and read on the side.
- When several things happen at once, only the one that matters most is said, and what is no longer news is dropped.
- While somebody watches, the usual news lines stay away (`headlines` has the few exceptions), so that not everything is said twice.

## On the page

- A screen leaves nothing in the browser (no saved room, no statistics) and has nothing to answer, so no screen may ever wait there for a tap.
- It is read from across the room: on big displays the whole of `.hud` is drawn larger.
- `cb.start` must do for a screen whatever draws from the war's dice for the players (`AI.meet`), or it falls out of step.
