---
paths:
  - "src/music.ts"
  - "src/music/**"
  - "src/songs.ts"
  - "src/songs/**"
  - "src/main/sound.ts"
  - "test/unit/music/**"
  - "test/unit/songs/**"
  - "test/pages/music.test.ts"
  - "test/pages/music/**"
---

# Sound

The comment at the top of `src/music.ts` says how the score follows the war, which kinds of sound there are, and where they are. `src/music/types.ts` lists every sound by name, and when it is heard, so a new one starts there.

- **Pieces** are data in `src/songs/sheets.ts`, in the notation that `notation.ts` explains. `SETS` (`src/songs.ts`) says which take turns in an ordinary war, against each campaign foe, with two players left, and in a last stand. A piece changes at the end of a phrase, usually after a new day.
- **Sounds:** `src/music/heard-events.ts` turns events into them, and `unannounced.ts` covers what has no event, such as dials filling. Limit frequent ones in `HUSH`.
- `Music.counts` in the console shows what has been heard.
- **A change that should not be heard** has two checks. `test/unit/music/` says which sounds a war makes for whom, with `recording-context.ts` standing in for the browser's audio. `npx playwright test music` renders every piece and every sound, and fails on one that is broken, clipped or silent.
