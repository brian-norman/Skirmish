---
paths:
  - "public/sim.js"
  - "test/fights.js"
  - "test/cargo.js"
  - "test/maps.js"
  - "test/teams.js"
---

# The simulation

`CLAUDE.md` has the rules that must never break: repeatable maths, plain data, `mark` and `fit`. For how the game itself works, see `docs/RULES.md`.

## Ground

- Terrain (`s.woods`, `s.hills`, `s.bridges`) is part of the state, listed in seat order.
- `climb` slows troops going up a hill and speeds them coming down (`RULES.hill`). Ways round (`quickest`) ignore it, because going over the top is about as quick as going round. Check that again (`fights.js`) before making slopes steeper.
- **Each thing does one thing:** a forest hides, a hill gives a die, a river slows. Do not add exceptions ("no charging in a forest", "a shorter run-up downhill"). Those were measured and made no difference, and they were most of the rules page.

## Water and boats

- Deep water is outlines: `s.coast` (empty when land fills the map) and `s.lakes`. Replace these lists, never edit them in place: `chart` and `ways` cache what follows from them.
- Anything that sets a position or a target needs `ashore`. Anything that sends troops at something near needs `dryWay`.
- A step of a troop's way (`t.wp`) with a fourth number is sailed, and `t.sail` says since when. Only then may a troop be in deep water.
- So anything that clears `wp`, moves a troop or changes its owner must leave those afloat alone, or call `route` again, which finds them a shore.

## Wagons

- Wagons (`haul`) are drops that move. To send troops to meet one, read where it will be from `Sim.whither`, never from `d.x`.
- They come only in wars of `RULES.wagon.from` players or more, because the lab says so (`test/METRICS.md`), and where a campaign mission sends one.

## Buildings and walls

- Being taken stops a building training (`spawn`), in every kind of war. It rewards small raids and keeps the middle of a war moving.
- Walls wear at dawn (`crumble`), except those that ring a base of their own side (`Sim.rings`), and never in the campaign's scripted missions. In the endgame all of them do.

## Teams

- They are played online, and in the campaign, where friends are on yours. Every player has a `team`, their own id in a free-for-all. `s.teams` is set when there are real ones.
- Compare owners only for what stays personal: orders, housing, tray, last stand. For anything else ask `Sim.ally`.
- `s.over` names one winner, so whether you won is `Sim.ally(s, s.over, ME)`.
- Neither the first war nor the practice map has teams, so they are explained by a line in `NOTES`.

## Duels

- A duel is a war of two from the start, not teams or the campaign. It gets the crown as well, and `fortunes` sets `p.spur`, how much faster the weaker player trains (`RULES.behind`).
- That is a trade: more of it keeps a duel in doubt for longer, but lets the better player win less. Judge any change with `lab.js 2` and `lab.js 2 --suite skill` together, on 1000 wars or more: without it, 300 showed nothing and 1000 a clear loss.
- A line in `NOTES` explains it, as there is nothing to do about it.

## The endgame

- It starts in `fortunes` (`RULES.final`) when two sides are left and `from` days have passed, or after `late` days however many are left. So never assume two sides in it. `s.final` is when it began, or null.
- **Why it exists:** the siege crate ends a war against somebody who walls themselves in and never comes out, which wars between computers do not show.
- It never starts by itself in a scripted campaign mission or on the practice map. The practice map and the mission `hammer` set `s.final` themselves.
- `sieges` schedules the siege crate, an ordinary drop of kind `siege` with its own ring (`Sim.ringOf`) and dial. `fairSpot` places it by walking time, not distance. `p.siege` is when a player's siege power runs out.
- Conceding is the command `yield`, refused outside the endgame. It goes through `knockOut` and marks the player `gave`.

## Events

- Kinds in the `BIG` set are never dropped when the list is full.
