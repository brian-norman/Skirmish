---
paths:
  - "src/render.ts"
  - "src/render/**"
  - "src/marks.ts"
  - "src/seen.ts"
  - "test/unit/render/**"
  - "tools/lab/frames.ts"
  - "tools/lab/frames/**"
  - "tools/lab/pictures.ts"
  - "tools/lab/pictures/**"
---

# Drawing

The header of `src/render.ts` maps the folder. Every layer of a frame gets a `Stage` (`src/render/stage.ts`) with what they share. Motion that is only for show is keyed by object or id (`src/render/motion.ts`).

`src/render.ts` needs a browser as soon as it loads, so Node cannot load it. What must run there, such as the words of the page, takes its colours straight from `src/render/palette.ts`.

`src/render/types.ts` says what drawing is given: `View` is what the page tells it, and nothing here writes to it. What the coach, the practice map or a mission points at is a `Mark` (`src/marks.ts`). `src/seen.ts` has the war as those see it who only look.

**A change that should not show** is checked with `node tools/lab/pictures.ts origin/main`, which compares every pixel of a few dozen scenes.

## Ground

- The ground is soft and shaded; pieces, troops and walls stay flat with thick ink. That contrast is what keeps them readable. Light comes from the north-west.
- `paintGround` paints it a tile at a time and `layGround` only moves the tiles. They are painted afresh when something in the list `sourcesOf` changes, so anything new that is drawn there must be in that list, and nothing in it may move.
- `paintCountryside` colours the country round forests, ponds and hills. It is worked out from those lists, so it needs nothing in the state. Keep it paler than the forests and hills themselves, or their edges are lost.
- A tile draws only what lies in its `box`. Whatever sticks out of its own place (a shadow, a rock face) needs that much added where `src/render/ground/land.ts` and `painter.ts` choose (the `…_MARGIN`s there), or it is cut off at the edge of a tile.
- Never let `drawImage` copy from past the edges of a picture: Chromium leaves the rest empty, but some browsers stretch what there is over the whole place.
- **What is drawn must match the rules:** the edges of a hill's flat tops, a forest and the shore are exactly where the rules put them, since standing on the right side of one wins fights. Rock faces, banks, shadow and grass are only drawn, and must not hide those edges.

## Speed

`node tools/lab/frames.ts origin/main` compares frames in crowded wars. The worst frame matters more than the usual one.

- Leave out what `isOnScreen` says is off the screen, but call `ageOf` first, or things pop up as if new when the camera gets there.
- Draw many circles one at a time, never as one path.
- Cover the whole screen as seldom as possible. By night every tile has a second picture with the darkness, the lamps and castle reach already in it (`paintNightTile`), which is made again when a light near it changes. While zooming, or before the tiles are ready, `layDarkness` lays the same over the whole screen, so the two must look alike.
- A light that moves must do so in steps (`lightsOf`), or its tiles are made again every frame.

## Pieces

- The look of a piece is one entry in `PIECES` (`src/render/pieces/piece-looks.ts`), used by the map, the tray and the morning cards.
- It must read at 20 px, in every player colour and at night, and not look like a troop (a dot) or a tree (a small triangle).
- `drawTowerInScaffolding` draws a tower going up. Teammates' things are edged in your colour (`isMate`).

## Names online

`view.names` puts people's names on the map in their colours. They must follow only troops the player can see, or a name gives away an army in a forest.

## Pieces with a name of their own

Whatever a campaign mission calls by its own name (a hive, a quarry, a stash) needs its own piece, or nobody can tell which building is meant:

1. Give it an entry with a `size`.
2. Let the mission's `look` say who wears it (`costumesAt`).
3. Name the mission's `piece`, the picture beside the task and the goal.
4. Write its name on the roof with `nameTags` in the mission's `marks`.

It is only a look: underneath it stays a barracks, base or crate in its owner's colour, and nothing of it is in the state.
