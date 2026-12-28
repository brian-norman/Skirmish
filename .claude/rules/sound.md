---
paths:
  - "public/music.js"
  - "public/songs.js"
  - "test/music.js"
---

# Sound

The comment at the top of `music.js` says how the score follows the war, and which kinds of sound there are.

- **Pieces** are data in `songs.js`. `SETS` says which take turns in an ordinary war, against each campaign foe, with two players left, and in a last stand. A piece changes at the end of a phrase, usually after a new day.
- **Sounds:** `feed` turns events into them, and `watch` covers what has no event, such as dials filling. Limit frequent ones in `HUSH`.
- `Music.counts` in the console shows what has been heard.
