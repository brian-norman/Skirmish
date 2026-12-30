---
paths:
  - "public/net.js"
  - "public/relay-client.js"
  - "public/replay.js"
  - "worker/relay.mjs"
  - "worker/war.mjs"
  - "test/clock.js"
  - "test/net.js"
  - "test/pace.js"
  - "test/relay.js"
  - "test/room.js"
---

# Online play

The comments at the top of `net.js`, `relay.mjs` and `war.mjs` say how players keep in step and what the relay does.

- **Nobody waits for anybody.** Phones lose their connection all the time: a lift, a change from Wi-Fi to mobile data, a look at a message. Only the phone it happens to may notice. So nothing in the war may depend on one particular player's browser, and the clock must never stop for one. `net/faults` checks it. The mornings are the one exception, and a rule of the game (`CHOOSE`).
- **The relay does not know when a war is over.** The clock runs for as long as somebody checks in, so `follow` stops doing that soon after the end.
- **A silent line is a dead line.** Browsers can take minutes to report a lost connection. Turns come ten times a second, so `follow` dials again as soon as they stop.
- **Even before quick.** `drive` stays a few turns behind the clock (`pad`), so that a late one is not seen. An empty hand adds a turn, and one is given up only after a while in which there was always one to spare. The picture may slow down or stand still, but never go back. `pace` measures it.
- **A host leaves the page to send the code,** and phones then drop the connection. So guests wait for the host, inside the room and at its door (`wait`), before they are told that nobody is there. The page itself may be gone too, so `main.js` keeps what `lodge` gives it, and the menu offers the host *Back to room*: with the same key they are the same person to everyone waiting (`reopen`).
- **Whoever gives up on a room may be entering another.** After every `await` on the way in, check that the room is still the one you are in (`same`).
- **Nobody is thrown out for good.** After `AWAY` without a word the computer plays (`ai`). Whoever is back, even after closing the page, asks the relay for the turns after their own copy (`sync`), runs through them, and gets their seat with `me`, the reverse of `ai`. `main.js` keeps that copy in `localStorage` (`saveRoom`), and the menu offers it as *Rejoin room*.
- **The relay may forget the war at any time**, because it keeps it only in memory: a new version goes live, or everyone was away. Whoever has the most of it then opens it again (`need`, `open`). From there on it may differ from what others saw, which is what `eras` keep track of.
- **A copy that does not fit** (`old`, `off`) is replaced by another player's, sent as letters (`fall`, `seek`, `feed`, `load`).
- **Trust nothing:** a state from another player must pass `sane`, because parts of it reach the page.
- **Teams:** the lobby sends only the mode and each person's side. `Net.teams` works out everyone's team from that, the same in every browser.
- **Changing the messages:** pages stay open for days, so old and new ones meet in a room. Raise `V` in `net.js` when they can no longer play together.
- **Replays** are made of the commands alone (`P.tape`, `replay.js`), so anything that changes the state of an online war outside `world`, `obey` and `tick` makes them end differently. The tape goes along with a copy of the war, but not a long one, as coming back quickly matters more. Whoever got a copy without it is offered no replay. `net/replay` checks all this.
- **Connection limit:** the relay limits new connections from one address (`JOINS` in `wrangler.jsonc`), which is why every part of `test/relay.js` starts a relay of its own.
