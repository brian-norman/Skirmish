---
paths:
  - "public/campaign.js"
  - "public/faces.js"
  - "test/campaign.js"
  - "test/missions.js"
---

# The campaign

Solo only: twenty-two missions in one line (`MISSIONS`), each opened by the one before, in five chapters (`CHAPTERS`).

## The story

It is one story, so keep the order. People arrive one at a time and are given time before anything dramatic happens to them. Never bring in two new people at once.

1. **Meeting them:** the Duchess and the Magpie at the start, the Mason in `hill`, the Captain in `ferry`, the Beekeeper in `honey`, the Postmaster in `parcels`, the Major in `bridge`. You serve tea with the Duchess (`tea`), build a bridge with the Mason (`stones`) and meet everybody at the fair (`king`).
2. **The turn:** the Duchess takes the bridge and turns on you.
3. **Making friends,** one by one: `siege`, `tower`, `orchard`, `lights`, `mail`, `medal`.
4. **The end:** her palace (`masterpiece`), and a last war of all against all (`friday`).

Why she did it is a mystery with clues: the crates come from her (`pantry`), her invitations went out without stamps (`mail`), and the Magpie has the stamps (`masterpiece`).

## Every element has its mission

It is met alone before it is mixed with others. A new mechanic wants one too.

| Element | Mission |
| --- | --- |
| Crates | `crates` |
| Woods and guards | `posts` |
| Hills | `hill` |
| Boats | `ferry`, `lights` |
| Wagons | `parcels`, `mail` |
| The crown | `king`, `crowning` |
| Last stands | `siege` |
| Siege crates and crumbling walls | `hammer` |

## Words

- **Keep reading low.** A mission has one `quote`, one `task`, one or two rules in `how` and one line at the end (`won`). Nobody says more than about eight words on the map.
- `campaign.js` (the test) fails a briefing over 50 words, or one whose `how` is hidden until you scroll. On a phone the line of missions slides sideways to leave room for it.
- Hint at the past in jokes and in the drawings, never in paragraphs.
- `BANTER` has what any two of them say when they share a map, drawn by chance once a mission (`chat`). A new character needs lines with everyone.
- `CAST` holds who they are, what they know of each other (the comment above it) and `lore`, one line each that changes as the story goes on.
- `speak` makes anyone talk, on the map or not. `say` is a plain notice.

## How a mission runs

- It is an ordinary war with `s.mission = { id, … }`, saved in its own slot. `Campaign.step` runs after `AI.step`, scripts everyone but you, and ends the war by setting `s.over`.
- Player 0 is you, 1 is the foe (`foe`), 2 and up are friends (`pals`) on your team, or `rivals` out for themselves in `king` and `friday`. The Magpie changes sides during `siege`, so ask `ally`.
- It is lost when your base falls, whoever else still stands.
- **Progress must be plain data on `s.mission`,** because functions are looked up again by id after a load. What a script keeps for a friend goes in `own(s, o)`.
- Several steps can run before `s.ev` is emptied, so never count events. Keep counts in the state (`p.opened`).
- A saved mission whose id no longer exists is ignored (`under` in `main.js`), so give a mission a new id when its map or meaning changes.

## Rules of a mission

- **Two missions are `real`** (`king`, `friday`): `s.mission.real` means that all the rules of an ordinary war hold and everyone plays by the temper in their `CAST` entry, one each of the seven. So whoever knows the characters knows the tempers.
- Ask `Sim.tale(s)`, not `s.mission`, whether the rules of a story apply.
- Others switch on one rule by themselves:
  - `s.scripted = false` lets last stands and the crown happen.
  - `s.crown = FOE` with `s.scripted` keeps the crown on one head.
  - `s.final` and `s.siegeAt` bring siege crates.

## Maps

- Four come back later in the story (`valley`, `grove2`, `flood`, `ridge`). Changing one changes both missions.
- Water comes from `shore`, `strait` and `round` (the comment above them). Boats land only where the water reaches into the land.
- An island is two lakes that overlap, which `seams` in `render.js` hides. Lakes must all run the same way round.

- `s.wade` puts a river in flood. A crate with an `own` is that player's hoard: they guard it and leave it shut.

## Characters

A character is five things:

- **A mind** in `MINDS` (`ai.js`), under their id.
- **A set of pieces** in `SETS` (`songs.js`), under their id.
- **A `trait`:** `mends`, `quick`, `pace`, `sails` (boards at once, and fights as well afloat as ashore) or `hauls` (brings wagons home twice as fast). `GIFTS` is what friends teach you, including the Major's `drill`, a shorter run-up to charge.
- **A way of moving:** `raid` for the Mason's marches at fixed hours, `flock` for the Magpie's bands, `swarm` for the Beekeeper, who sleeps at night, `column` for the Major's charges, `heist` for whoever goes after wagons.
- **A face** in `HEADS` (`faces.js`), built from one simple shape in flat colours with a thick ink line, like the buildings on the map. `Faces.svg(id, colour, mood)` draws it, `calm`, `glad` or `cross`. It must still be recognisable at 44 px. Colours are fixed (`hue`); whoever's colour the player has taken wears `SPARE`.

## Difficulty

It is never chosen.

- **`push`** scales the foe's numbers, training and wits (`sharp`, see `honed` in `ai.js`; friends always think like `normal`). It is fixed when a mission is built and kept in `s.mission.push`.
- **Setting it:** the numbers do not rise in order, because the same push is harsher on some maps. Set one so that the bots in `missions.js` win a little less often than in the mission before. `missions.js 8 masterpiece 1.4,1.8,2.2` tries values, with the gifts a player would have by then.
- **`form`** (`prefs.form`) follows the player: a loss takes a step off the next try, a win adds half of one, and going back to a mission already won does not count.
- **Every mission needs a way to be lost,** or push only makes it longer. A loss shows the mission's `tip`, one or two sentences on how to play it better.
- **Check any balance change with `missions.js`:** every mission is a gate, so plain play must get through each one after a few losses.
