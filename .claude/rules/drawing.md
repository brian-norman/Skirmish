---
paths:
  - "public/render.js"
---

# Drawing

Motion that is only for show lives here, keyed by object or id, and never in the state.

## Ground

- The ground is soft and shaded; pieces, troops and walls stay flat with thick ink. That contrast is what keeps them readable. Light comes from the north-west.
- `paint` paints it once (water, land, hills, forests, bridges) on a canvas of its own, and `ground` only moves that picture with the camera. It is painted afresh when something in its list `of` changes, so anything new that is drawn there must be in that list, and nothing in it may move.
- **What is drawn must match the rules:**
  - The edge of each flat top of a hill (`terraces`) is exactly a ring of `RULES.hill.rings`, since standing on a higher one wins fights. Rock faces, shadow and grass are only drawn, and must not hide that edge.
  - A forest (`trees`) keeps its edge too, and lies flat so that it cannot pass for a hill.
  - The shore is exactly the edge of the rules. Bank, shadow and shallows are only drawn.

## Pieces

- The look of a piece is one entry in `PIECES`, used by the map, the tray and the morning cards.
- It must read at 20 px, in every player colour and at night, and not look like a troop (a dot) or a tree (a small triangle).
- `site` draws a tower going up. Teammates' things are edged in your colour (`mate`).

## Pieces with a name of their own

Whatever a campaign mission calls by its own name (a hive, a quarry, a stash) needs its own piece, or nobody can tell which building is meant:

1. Give it an entry with a `size`.
2. Let the mission's `look` say who wears it.
3. Name the mission's `piece`, the picture beside the task and the goal.
4. Write its name on the roof with `named` in `marks`.

It is only a look: underneath it stays a barracks, base or crate in its owner's colour, and nothing of it is in the state.
