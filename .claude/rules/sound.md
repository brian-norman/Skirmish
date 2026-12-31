---
paths:
  - "src/music.ts"
  - "src/songs.ts"
  - "src/music/**"
  - "test/pages/music.test.ts"
---

# Sound

The comment at the top of `music.ts` says how the score follows the war, and which kinds of sound there are. `src/music/types.ts` lists every sound by name, and when it is heard, so a new one starts there.

- **Pieces** are data in `songs.ts`. `SETS` says which take turns in an ordinary war, against each campaign foe, with two players left, and in a last stand. A piece changes at the end of a phrase, usually after a new day.
- **Sounds:** `feed` turns events into them, and `watch` covers what has no event, such as dials filling. Limit frequent ones in `HUSH`.
- `Music.counts` in the console shows what has been heard.
