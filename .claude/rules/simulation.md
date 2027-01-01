---
paths:
  - "public/sim.js"
  - "test/fights.js"
  - "test/cargo.js"
  - "test/maps.js"
  - "test/teams.js"
---

# The simulation

What each rule does is in the comments in `RULES`, and as players read it, in `public/guide.js`.

## Trying things out

- Any rule with an `on` can be switched off, and so can `neutrals`, `water.lakes` and `water.coast`, for example with `lab.js --set`.
- `Sim.create({ shape, climate })` asks for a kind of map (`SHAPES`, `CLIMATES`), and `Sim.create({ teams: [0, 0, 1, 1] })` for teams.
- To add a building, add it to `RULES`, and `blockedAt` handles the rest of placement. Give it an entry in `PIECES` (`render.js`) and a card in `KIT` (`main.js`).

## Ground

- Terrain (`s.woods`, `s.hills`, `s.bridges`) is part of the state, listed in seat order.
- A country is a shape (`SHAPES`), a climate (`CLIMATES`), and hills and forests of several forms (`HILLS`, `WOODS`). `heart` puts one landmark in the middle.
- A shape with `land` is built in `LANDS`: a field that is above 0 on land, put together from pieces with `join` and `cut`. `mould` traces the shore from it, gives every base its room and keeps only the biggest land, so a field must join everyone by land. Leave open ground in the middle too: the siege crate needs a place about as far from everyone (`fights.js`).
- On the continents every continent has a nature of its own, so rivals start in different country. Check a new shape for seats that keep winning with `node test/fair.js 4 <shape>`.
- Names of shapes and climates are at most 12 small letters, or the statistics refuse them.
- Ways round (`quickest`) ignore hills, because going over the top is about as quick as going round. Check that again (`fights.js`) before making slopes steeper.
- **Each thing does one thing:** a forest hides, a hill gives a die, water slows and takes the extra die away. Every exception is one more line on the rules page.

## Water

- Deep water is outlines: `s.coast` (empty when land fills the map) and `s.lakes`. Replace these lists, never edit them in place: `chart` and `ways` cache what follows from them. A shore must never cross itself.
- Anything that sets a position or a target needs `ashore`. Anything that sends troops at something near needs `dryWay`.

## Wagons, buildings and walls

- Wagons (`haul`) are drops that move. To send troops to meet one, read where it will be from `Sim.whither`, never from `d.x`.
- Being taken stops a building training (`spawn`). It rewards small raids and keeps the middle of a war moving.
- The ring round the base a player starts with is stronger than other walls (`gate.hp`). Such a wall carries its own strength in `full`, so ask `Sim.sound(w)` how strong a wall is when whole, never `RULES.wall.hp`. The base carries `home`, its first owner, so that a last stand mends the ring as strong as it was. Only `create` makes them: the first war, the practice map and the missions that lay out their own ground have ordinary walls.
- Walls stand until they are broken. Only in the endgame do they wear at dawn (`crumble`), all of them, even around a base.

## Tanks

- A tank is a troop with `hp` in `s.troops`, so whatever counts, moves or hides troops does so for tanks too. Leave them out (`!t.hp`) where a place in a fight, a crowd or a run-up is meant.
- **It needs company, and company needs it.** Alone it falls to a crowd, and beside troops it decides a fight. `escort` is the troops' side of that and `sighted` the tank's. Keep both when changing how anyone picks a target.
- What a tank's shell does to another tank waits until everyone has fired (`shoot`), or the first seat would win every duel of two.
- `armed` keeps tanks out of the first war and out of missions. A mission that wants one gives it to somebody's tray.
- The answers to it are a rush from several sides, an airstrike, and a tank of one's own. A change to its numbers must leave all three worth trying (`fights.js`).

## Teams

- They are played online, and in the campaign, where friends are on yours. Every player has a `team`, their own id in a free-for-all. `s.teams` is set when there are real ones.
- Teammates share castles and what they see, walk through each other's walls, help each other's troops nearby and carry on each other's takeovers. The last team standing wins, including anyone who fell on the way.
- Compare owners only for what stays personal: orders, housing, tray, last stand. For anything else ask `Sim.ally`.
- `s.over` names one winner, so whether you won is `Sim.ally(s, s.over, ME)`.

## Perks

- Only wars created with `perks: true` have them (`s.perks`): every single war (`fresh` in `main.js`), every online war (`perks` in what `Net` starts it with), and the wars of the lab. Not the first war, where the coach has enough to explain.
- A perk is a flag of its own name on the player. Some are also a character's trick in the campaign (`trait` and `GIFTS` in `campaign.js`), so whatever changes one changes the other: check with `missions.js`.
- For a new one, add it to `PERKS` here, `PERKS` in `main.js` and a picture in `render.js`, let a temper and a plan in `strategies.js` want it (`perks`), and stage it in `fights.js`. If it needs something not every war has, leave it out of the deal there (`dealPerks`).
- Computers take the perk but play no differently for it, so the lab says too little about what one is worth to a person.

## Duels

- A duel is a war of two from the start, not teams or the campaign. `fortunes` sets `p.spur`, how much faster the weaker player trains (`RULES.behind`).
- That is a trade: more of it keeps a duel in doubt for longer, but lets the better player win less. Judge any change with `lab.js 2` and `lab.js 2 --suite skill` together, on 1000 wars or more, because the effect is small.

## The endgame

- It can start with any number of players left (`RULES.final`), so never assume two sides in it. `s.final` is when it began, or null.
- **Why it exists:** the siege crate ends a war against somebody who walls themselves in and never comes out, which wars between computers do not show.
- It never starts by itself in a scripted campaign mission or on the practice map. The practice map and the mission `hammer` set `s.final` themselves.
- `sieges` schedules the siege crate, an ordinary drop of kind `siege` with its own ring (`Sim.ringOf`) and dial. `fairSpot` places it by walking time, not distance. `p.siege` is when a player's siege power runs out.
- Conceding is the command `yield`, refused outside the endgame. It goes through `knockOut` and marks the player `gave`.
