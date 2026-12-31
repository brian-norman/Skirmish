---
paths:
  - "src/sim.ts"
  - "src/sim/**"
  - "test/unit/sim/**"
  - "test/unit/maps/**"
  - "test/unit/fights/**"
  - "test/wars/**"
---

# The simulation

What each rule does is in the comments in `RULES`, and as players read it, in `src/guide/pages.ts`. The header of `src/sim.ts` maps the folder, and says in which order its files build on each other.

## The state

- `src/sim/types.ts` says what each field of the state means. A new field, command (`Command`) or event (`EventMap`) starts there, also when another module owns it.
- Mark a field `?` if any saved war can lack it. `fit` takes a `SavedState`, and what it fills in is listed there.
- Ids are tagged numbers (`PlayerId`, `TeamId`, `TroopId`…): plain numbers fit them all, but one kind does not fit another.
- **Names in it stay as they are,** short ones too (`o`, `k`, `tx`, `ev`). They are the format of saves and of what players online send each other.
- What can be worked out from the state goes in `cacheOf(s)` (`src/sim/cache.ts`), never on `s`, where it would be saved and sent. Whoever changes `s.walls` in place sets `cacheOf(s).walls` to null.

## Trying things out

- Any rule with an `on` can be switched off, and so can `neutrals`, `water.lakes` and `water.coast`, for example with `lab.ts --set`.
- `Sim.create({ shape, climate })` asks for a kind of map (`SHAPES`, `CLIMATES`), and `Sim.create({ teams: [0, 0, 1, 1] })` for teams.
- To add a building, add it to `RULES`, and `blockedAt` handles the rest of placement. Give it an entry in `PIECES` (`src/render/pieces/piece-looks.ts`) and a card in `KIT` (`src/main/pieces.ts`).

## Ground

- Terrain (`s.woods`, `s.hills`, `s.bridges`) is part of the state, listed in seat order.
- A country is a shape (`SHAPES`), a climate (`CLIMATES`), and hills and forests of several forms (`HILLS`, `WOODS`). `heart` puts one landmark in the middle.
- Making one (`create`) is a single long chain of random draws, so one draw more or less changes every map there is. `test/wars/worlds.test.ts` notices.
- A shape with `land` is built in `LANDS`: a field that is above 0 on land, put together from pieces with `joinFields` and `cutField`. `mould` traces the shore from it, gives every base its room and keeps only the biggest land, so a field must join everyone by land. Leave open ground in the middle too: the siege crate needs a place about as far from everyone.
- On the continents every continent has a nature of its own, so rivals start in different country. Check a new shape for seats that keep winning with `node tools/lab/fair.ts 4 <shape>`.
- Names of shapes and climates are at most 12 small letters, or the statistics refuse them.
- Ways round (`quickest`) ignore hills, because going over the top is about as quick as going round. Check that again (`test/unit/fights/`) before making slopes steeper.
- **Each thing does one thing:** a forest hides, a hill gives a die, water slows and takes the extra die away. Every exception is one more line on the rules page.

## Water

- Deep water is outlines: `s.coast` (empty when land fills the map) and `s.lakes`. Replace these lists, never edit them in place: what follows from them is remembered (`src/sim/ground/deep-water.ts`, `ways.ts`) for as long as the list is the same one. That goes for `s.river` too. A shore must never cross itself.
- Anything that sets a position or a target needs `ashore`. Anything that sends troops at something near needs `dryWay`.

## Wagons, buildings and walls

- Wagons (`haul`) are drops that move. To send troops to meet one, read where it will be from `Sim.whither`, never from `d.x`.
- Being taken stops a building training. It rewards small raids and keeps the middle of a war moving.
- Walls wear at dawn (`crumble`), but not in the campaign's scripted missions. In the endgame all of them do, even around a base, and in a scripted mission too.

## Teams

- They are played online, and in the campaign, where friends are on yours. Every player has a `team`, their own id in a free-for-all. `s.teams` is set when there are real ones.
- Teammates share castles and what they see, walk through each other's walls, help each other's troops nearby and carry on each other's takeovers. The last team standing wins, including anyone who fell on the way.
- Compare owners only for what stays personal: orders, housing, tray, last stand. For anything else ask `Sim.ally`.
- `s.over` names one winner, so whether you won is `Sim.ally(s, s.over, ME)`.

## Duels

- A duel is a war of two from the start, not teams or the campaign. `judgeFortunes` sets `p.spur`, how much faster the weaker player trains (`RULES.behind`).
- That is a trade: more of it keeps a duel in doubt for longer, but lets the better player win less. Judge any change with `lab.ts 2` and `lab.ts 2 --suite skill` together, on 1000 wars or more, because the effect is small.

## The endgame

- It can start with any number of players left (`RULES.final`), so never assume two sides in it. `s.final` is when it began, or null.
- **Why it exists:** the siege crate ends a war against somebody who walls themselves in and never comes out, which wars between computers do not show.
- It never starts by itself in a scripted campaign mission or on the practice map. The practice map and the mission `hammer` set `s.final` themselves.
- `scheduleSiegeCrate` brings the siege crate, an ordinary drop of kind `siege` with its own ring (`Sim.ringOf`) and dial. `fairSpot` places it by walking time, not distance. `p.siege` is when a player's siege power runs out.
- Conceding is the command `yield`, refused outside the endgame. It goes through `knockOut` and marks the player `gave`.
