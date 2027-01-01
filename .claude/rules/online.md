---
paths:
  - "public/net.js"
  - "public/relay-client.js"
  - "public/awards.js"
  - "public/score.js"
  - "test/score.js"
  - "test/awards.js"
  - "worker/relay.mjs"
  - "worker/war.mjs"
  - "test/clock.js"
  - "test/net.js"
  - "test/pace.js"
  - "test/perks.js"
  - "test/relay.js"
  - "test/room.js"
---

# Online play

The comments at the top of `net.js`, `relay.mjs` and `war.mjs` say how players keep in step and what the relay does.

- **Nobody waits for anybody.** Phones lose their connection all the time: a lift, a change from Wi-Fi to mobile data, a look at a message. Only the phone it happens to may notice. So nothing in the war may depend on one particular player's browser, and the clock must never stop for one. `net/faults` checks it. The mornings are the one exception, and a rule of the game (`CHOOSE`).
- **The first morning asks twice**, for a perk and then for the card, and everyone goes through it at their own pace. `tick` gives each of the two a time of its own (`PERK`, `CHOOSE`), and `Net.left` is what remains, for the countdown. `s.hold` counts the steps the war has stood still, so every copy moves on at the same one. Whoever is out of touch is a computer by then and chooses at once.
- **What a war began with travels in `go`**, `perks` too, so that one from before a new version goes on by its own rules after a reload.
- **The relay is only told when a war is over** (`over`), by each player for themselves. The clock runs for as long as somebody checks in, so `follow` stops doing that soon after the end.
- **A silent line is a dead line.** Browsers can take minutes to report a lost connection. Turns come ten times a second, so `follow` dials again as soon as they stop.
- **Even before quick.** `drive` stays a few turns behind the clock (`pad`), so that a late one is not seen. An empty hand adds a turn, and one is given up only after a while in which there was always one to spare. The picture may slow down or stand still, but never go back. `pace` measures it.
- **A host leaves the page to send the code,** and phones then drop the connection. So guests wait for the host, inside the room and at its door (`wait`), before they are told that nobody is there. The page itself may be gone too, so `main.js` keeps what `lodge` gives it, and the menu offers the host *Back to room*: with the same key they are the same person to everyone waiting (`reopen`).
- **Whoever gives up on a room may be entering another.** After every `await` on the way in, check that the room is still the one you are in (`same`).
- **Nobody is thrown out for good.** After `AWAY` without a word the computer plays (`ai`). Whoever is back, even after closing the page, asks the relay for the turns after their own copy (`sync`), runs through them, and gets their seat with `me`, the reverse of `ai`. `main.js` keeps that copy in `localStorage` (`saveRoom`), and the menu offers it as *Rejoin room*.
- **Whoever comes late watches** (`spectate`), on a copy from a player, and so does anyone in the lobby who has no seat when a war begins. Their seat is -1. For the relay they are `eyes`: they get the turns, but they have no vote on what is right and do not keep the clock going, so nothing in the war may depend on them.
- **Who watches has no name in the room** (only `eye`), or the next lobby would seat them while they still look at the end. They ask for a seat like everyone else, with `rematch`. Whoever comes between two wars waits at the door.
- **The relay may forget the war at any time**, because it keeps it only in memory: a new version goes live, or everyone was away. Whoever has the most of it then opens it again (`need`, `open`). From there on it may differ from what others saw, which is what `eras` keep track of.
- **A copy that does not fit** (`old`, `off`) is replaced by another player's, sent as letters (`fall`, `seek`, `feed`, `load`).
- **Trust nothing:** a state from another player must pass `sane`, because parts of it reach the page.
- **Teams:** the lobby sends only the mode and each person's side. `Net.teams` works out everyone's team from that, the same in every browser.
- **Changing the messages:** pages stay open for days, so old and new ones meet in a room. Raise `V` in `net.js` when they can no longer play together.
- **A rematch** (`rematch`) stays in the room of the war that ended. Whoever is still on the end screen has no seat in it until they ask (`again`), or a computer would soon play for them. The relay refuses a new war while somebody is still in the old one (`finished`), so `start` asks again for a while.
- **The score of a room** (`score.js`) has no home of its own, as the relay knows nothing of the game and the host changes. It goes along in `go`, which whoever rejoins has too, and after a war everyone adds the winner to it (`tally`). In the lobby the host has it, and whoever comes from a war shows theirs (`score`): the one with the most wars counts. People are told apart by their id in the room, and a page that was loaded again by its name.
- **The awards** at the end (`awards.js`) come from the state alone, never from events, as whoever rejoined has missed those. Everyone gets one: what they did more of than anybody, or else something that is true of them. None may make fun of who did worst.
- What only the awards need is in `p.deeds` and stays out of `mark`, so pages that do not keep it can share a room. `s.tallied` shows if such a page had the war for a while, and then the awards leave `deeds` alone.
- **Connection limit:** the relay limits new connections from one address (`JOINS` in `wrangler.jsonc`), which is why every part of `test/relay.js` starts a relay of its own.
