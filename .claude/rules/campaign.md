---
paths:
  - "src/campaign.ts"
  - "src/campaign/**"
  - "src/faces.ts"
  - "src/faces/**"
  - "src/main/campaign-screen.ts"
  - "src/main/mission-list.ts"
  - "test/unit/campaign/**"
  - "test/unit/faces/**"
  - "test/pages/campaign.test.ts"
  - "test/pages/campaign/**"
  - "test/wars/missions.test.ts"
  - "tools/lab/missions.ts"
  - "tools/lab/missions/**"
---

# The campaign

Solo only: one line of missions (`MISSIONS`), each opened by the one before, in chapters (`CHAPTERS`). The comment above `CAST` (`src/campaign/cast.ts`) tells the characters' history and the mystery behind the story.

`src/campaign/types.ts` says what a character and a mission are made of, and `src/campaign/state.ts` what a mission keeps in the war (`s.mission`). Every mission has a file of its own in `src/campaign/missions/`, named after its id, and the header of `src/campaign.ts` maps the rest.

## The story

- It is one story, so keep the order: the Duchess is lovely to you while you clear her army's way, she turns on you in `bridge`, those she used before you become your friends one by one, and it ends in her palace and a last war of all against all.
- **Nobody just turns up.** Whoever arrives does so because the plot needs them, already has a history with somebody you know, and leaves a clue behind. The comment above `CAST` says what brings each one.
- **She is sweet in every line,** also when she takes your house. Never let her sneer at you: the others give the warnings, and she gives the presents.
- **What is planted must be picked up:** the house, the chair and the guard were the Magpie's first (`posts`, `stones`, `parcels`), and all three count in `bridge` and `siege`. "For picnics" (`stones`) comes back in `bridge`, and the boots (`honey`, `king`) turn out to be her army. Change one end and you change the other.
- People arrive one at a time and are given time before anything dramatic happens to them. Never bring in two new people at once.
- **Every element is met alone before it is mixed with others:** crates in `crates`, woods and guards in `posts`, hills in `hill`, a river in flood in `stones`, wagons in `parcels` and `mail`, the crown in `king` and `crowning`, last stands in `siege`, siege crates and crumbling walls in `hammer`.

## Words

- **Keep reading low.** A mission has one `quote`, one `task`, one or two rules in `how` and one line at the end (`won`). Nobody says more than about eight words on the map.
- `test/pages/campaign.test.ts` fails a briefing that is too long, or one whose `how` is hidden until you scroll. On a phone the line of missions slides sideways to leave room for it.
- Hint at the past in jokes and in the drawings, never in paragraphs.
- A new character needs lines in `BANTER` with everyone.
- **Changing sides is a scene, not a line.** `betray` and `join` events with an `x` and `y` turn the camera there, and `s.mission.tune` changes the music. `crossing` is the one in `bridge`: the war is won by then, so nothing in it can lose it.
- `speak` makes anyone talk, on the map or not. `announce` is a plain notice.

## How a mission runs

- The functions other modules call take a `MissionWar`. Ask `Campaign.isMissionWar(s)` first, as TypeScript does not learn it from `s.mission`.
- It is saved in its own slot. `Campaign.step` runs after `AI.step`, scripts everyone but you, and ends the war by setting `s.over`.
- Player 0 is you, 1 is the foe (`foe`), 2 and up are friends (`pals`) on your team, or `rivals` out for themselves. The Magpie changes sides during `siege`, and the Duchess and the Major at the end of `bridge`, so ask `ally`.
- It is lost when your base falls, whoever else still stands.
- **Progress must be plain data on `s.mission`,** listed for each mission in `MissionNotes`, because functions are looked up again by id after a load. What a script keeps for a friend goes in `notesOf(s, owner)`.
- Several steps can run before `s.ev` is emptied, so never count events. `once` does something the first time only. Keep counts in the state (`p.opened`).
- A saved mission whose id no longer exists is ignored (`usableMission` in `src/main/save-format.ts`), so give a mission a new id when its map or meaning changes.
- The map behind a briefing is the mission's own (`showMissionMap` in `src/main/campaign-screen.ts`), standing still.

## Rules of a mission

- **A `real` mission** (`s.mission.real`) has all the rules of an ordinary war, and everyone plays by the temper in their `CAST` entry. So ask `Sim.tale(s)`, not `s.mission`, whether the rules of a story apply.
- Others switch on one rule by themselves:
  - `s.scripted = false` lets last stands and the crown happen.
  - `s.crown = FOE` with `s.scripted` keeps the crown on one head.
  - `s.final` and `s.siegeAt` bring siege crates.
- To send troops to meet a wagon, read where it will be from `Sim.whither`, never from `d.x`.

## Maps

- Four come back later in the story: `valley.ts`, `twins-orchard.ts`, `flooded-river.ts` and `hilltop.ts` in `src/campaign/maps/`. Changing one changes both missions.
- Water comes from `smoothShore` and `pond`, and woods from `grove` (`landscape.ts`).

## Characters

A character is five things:

- **A mind** in `MINDS` (`src/ai/minds.ts`), under their id.
- **A set of pieces** in `SETS` (`src/songs.ts`), under their id.
- **A `trait`,** one of the tricks explained at `Player` in `src/sim/types.ts`. `GIFTS` is what friends teach you.
- **A way of moving:** `raid`, `flock`, `swarm`, `column` or `heist` (`src/campaign/scripts/`).
- **A face** in `HEADS` (`src/faces.ts`), with a file in `src/faces/`, built from one simple shape in flat colours with a thick ink line, like the buildings on the map. `Faces.svg(id, colour, mood)` draws it, `calm`, `glad` or `cross`. It must still be recognisable at 44 px. The Duchess and the Magpie are opposites on purpose: she is regal, like a princess, and the Magpie is the scruffy rebel next door. Colours are fixed (`hue`); whoever's colour the player has taken wears `SPARE_COLOR`.

## Difficulty

It is never chosen: the comment at the top of `src/campaign/difficulty.ts` explains `push` and `form`.

- **Where push goes:** into the foe's numbers, training and wits (`sharp`, see `withSharpness` in `src/ai/brain.ts`; friends always think like `normal`). It is fixed when a mission is built and kept in `s.mission.push`.
- **Setting it:** the numbers do not rise in order, because the same push is harsher on some maps. Set one so that the bots in `missions.ts` win a little less often than in the mission before. `node tools/lab/missions.ts 8 masterpiece 1.4,1.8,2.2` tries values, with the gifts a player would have by then.
- **Every mission needs a way to be lost,** or push only makes it longer. A loss shows the mission's `tip`, one or two sentences on how to play it better.
- **Check any balance change with `missions.ts`:** every mission is a gate, so plain play must get through each one after a few losses.
