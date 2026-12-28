---
paths:
  - "public/music.js"
  - "public/songs.js"
  - "test/music.js"
---

# Sound

All of it is synthesised.

- **Pieces** are data in `songs.js`. `SETS` says which take turns in an ordinary war, against each campaign foe, with two players left, and in a last stand. A piece changes at the end of a phrase, usually after a new day.
- **Sounds** in `music.js` are one of three kinds:
  - an `accent`, played by the score, in tune and on the beat
  - an `fx`, a noise from a place on the map, panned and faded by the camera
  - a `touch`, the player's own hand
- `feed` turns events into these, and `watch` covers what has no event, such as dials filling. A new event should get a sound there.
- Limit frequent ones in `HUSH`. `Music.counts` in the console shows what has been heard.
