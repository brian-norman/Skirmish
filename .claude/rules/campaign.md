---
paths:
  - "public/campaign.js"
  - "public/faces.js"
  - "test/campaign.js"
  - "test/missions.js"
---

# The campaign

Solo only: one line of missions (`MISSIONS`), each opened by the one before, in chapters (`CHAPTERS`). The comment above `CAST` tells the characters' history and the mystery behind the story.

## The story

- It is one story, so keep the order: you meet the neighbours, the Duchess turns on you in `bridge`, you make friends one by one, and it ends in her palace and a last war of all against all.
- People arrive one at a time and are given time before anything dramatic happens to them. Never bring in two new people at once.
- **Every element is met alone before it is mixed with others:** crates in `crates`, woods and guards in `posts`, hills in `hill`, boats in `ferry` and `lights`, wagons in `parcels` and `mail`, the crown in `king` and `crowning`, last stands in `siege`, siege crates and crumbling walls in `hammer`.

## Words

- **Keep reading low.** A mission has one `quote`, one `task`, one or two rules in `how` and one line at the end (`won`). Nobody says more than about eight words on the map.
- `test/campaign.js` fails a briefing that is too long, or one whose `how` is hidden until you scroll. On a phone the line of missions slides sideways to leave room for it.
- Hint at the past in jokes and in the drawings, never in paragraphs.
- A new character needs lines in `BANTER` with everyone.
- `speak` makes anyone talk, on the map or not. `say` is a plain notice.

## How a mission runs

- It is saved in its own slot. `Campaign.step` runs after `AI.step`, scripts everyone but you, and ends the war by setting `s.over`.
- Player 0 is you, 1 is the foe (`foe`), 2 and up are friends (`pals`) on your team, or `rivals` out for themselves. The Magpie changes sides during `siege`, so ask `ally`.
- It is lost when your base falls, whoever else still stands.
- **Progress must be plain data on `s.mission`,** because functions are looked up again by id after a load. What a script keeps for a friend goes in `own(s, o)`.
- Several steps can run before `s.ev` is emptied, so never count events. Keep counts in the state (`p.opened`).
- A saved mission whose id no longer exists is ignored (`under` in `main.js`), so give a mission a new id when its map or meaning changes.
- The map behind a briefing is the mission's own (`preview` in `main.js`), standing still.

## Rules of a mission

- **A `real` mission** (`s.mission.real`) has all the rules of an ordinary war, and everyone plays by the temper in their `CAST` entry. So ask `Sim.tale(s)`, not `s.mission`, whether the rules of a story apply.
- Others switch on one rule by themselves:
  - `s.scripted = false` lets last stands and the crown happen.
  - `s.crown = FOE` with `s.scripted` keeps the crown on one head.
  - `s.final` and `s.siegeAt` bring siege crates.
- To send troops to meet a wagon, read where it will be from `Sim.whither`, never from `d.x`.

## Maps

- Four come back later in the story (`valley`, `grove2`, `flood`, `ridge`). Changing one changes both missions.
- Water comes from `shore`, `strait` and `round` (the comment above them). Boats land only where the water reaches into the land.

## Characters

A character is five things:

- **A mind** in `MINDS` (`ai.js`), under their id.
- **A set of pieces** in `SETS` (`songs.js`), under their id.
- **A `trait`,** explained under "Tricks a player may have" in `sim.js`. `GIFTS` is what friends teach you.
- **A way of moving:** `raid`, `flock`, `swarm`, `column` or `heist`.
- **A face** in `HEADS` (`faces.js`), built from one simple shape in flat colours with a thick ink line, like the buildings on the map. `Faces.svg(id, colour, mood)` draws it, `calm`, `glad` or `cross`. It must still be recognisable at 44 px. Colours are fixed (`hue`); whoever's colour the player has taken wears `SPARE`.

## Difficulty

It is never chosen: the comment above `STEP` explains `push` and `form`.

- **Where push goes:** into the foe's numbers, training and wits (`sharp`, see `honed` in `ai.js`; friends always think like `normal`). It is fixed when a mission is built and kept in `s.mission.push`.
- **Setting it:** the numbers do not rise in order, because the same push is harsher on some maps. Set one so that the bots in `missions.js` win a little less often than in the mission before. `missions.js 8 masterpiece 1.4,1.8,2.2` tries values, with the gifts a player would have by then.
- **Every mission needs a way to be lost,** or push only makes it longer. A loss shows the mission's `tip`, one or two sentences on how to play it better.
- **Check any balance change with `missions.js`:** every mission is a gate, so plain play must get through each one after a few losses.
