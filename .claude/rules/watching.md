---
paths:
  - "public/director.js"
  - "public/booth.js"
  - "test/watch.js"
---

# Watching a war

Two kinds of people watch: a player who is out, and somebody who came to a room when its war had begun (`net.eye` in `main.js`, where `ME` is then `NONE`; [online](online.md) says how they get there). Whoever came late has no colour, so nothing may look up their player without `me()`, and their wars are not counted in the statistics. The director moves the camera and two commentators talk. In `main.js`, `tv` is set for as long as that lasts. They see everything, troops in forests too.

## The camera (`director.js`)

- **It is there before things happen**, because a copy of the war (`scout`) runs `AHEAD` seconds in front of it, a bit in every frame. The copy gets no orders that nobody has given yet, so it is a good guess and no more: what it foresees moves the camera, and only what has really happened is reported as a fact.
- The copy shares the terrain with the real war and nothing else. Whatever else the state gains is copied by itself.
- `big` and `SMALL` say what an event is worth. `node test/watch.js` measures whether falls and captured bases are in the picture two seconds early.
- It must be called before `main.js` empties `s.ev`.
- It leaves some country round every fight, holds a shot for a while (`LEAST`) and tires of it later (`BORED`). With reduced motion it cuts instead of flying.
- Whoever moves the map gets it for some seconds (`FREE`), and a button gives it back sooner.

## The commentators (`booth.js`)

- They are the campaign's characters, and must sound like it: read their `lore` and lines in `campaign.js` before writing any. They comment on players, whose names and pronouns are anybody's, so use names and never "he" or "she".
- The director hands over beats, and `LINES` has a few lines for each kind from each of the six. A new kind needs lines from all of them, and `test/watch.js` checks that.
- Some ten words at most. People look at the map, and read on the side.
- When several things happen at once, only the one that matters most is said, and what is no longer news is dropped.
- While somebody watches, the usual news lines stay away (`headlines` has the few exceptions), so that not everything is said twice.
