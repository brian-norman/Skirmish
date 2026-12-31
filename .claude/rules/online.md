---
paths:
  - "src/net.ts"
  - "src/net/**"
  - "src/relay-client.ts"
  - "src/protocol.ts"
  - "src/main/online-war.ts"
  - "src/main/lobby*.ts"
  - "src/main/saves.ts"
  - "worker/relay.ts"
  - "worker/room.ts"
  - "worker/war.ts"
  - "worker/claims.ts"
  - "worker/messages.ts"
  - "worker/requests.ts"
  - "worker/checks.ts"
  - "worker/rate-limit.ts"
  - "worker/types.ts"
  - "test/unit/net/**"
  - "test/unit/worker/**"
  - "test/unit/clock*"
  - "test/unit/pace*"
  - "test/pages/online/**"
  - "test/server/**"
---

# Online play

The comments at the top of `src/net.ts`, `worker/relay.ts`, `room.ts` and `war.ts` say how players keep in step, what the relay does, and where things are.

- **Nobody waits for anybody.** Phones lose their connection all the time: a lift, a change from Wi-Fi to mobile data, a look at a message. Only the phone it happens to may notice. So nothing in the war may depend on one particular player's browser, and the clock must never stop for one. The case `faults` in `test/pages/online/cases/` checks it. The mornings are the one exception, and a rule of the game (`CHOOSE` in `src/net/limits.ts`).
- **The relay is only told when a war is over** (`over`), by each player for themselves. The clock runs for as long as somebody checks in, so `follow` (`src/net/heartbeat.ts`) stops doing that soon after the end.
- **A silent line is a dead line.** Browsers can take minutes to report a lost connection. Turns come ten times a second, so `follow` dials again as soon as they stop.
- **Even before quick.** `drive` (`src/net/playback.ts`) stays a few turns behind the clock (`margin`), so that a late one is not seen. An empty hand adds a turn, and one is given up only after a while in which there was always one to spare. The picture may slow down or stand still, but never go back. `npx vitest run pace` measures it.
- **A host leaves the page to send the code,** and phones then drop the connection. So guests wait for the host, inside the room and at its door (`Net.cb.wait`), before they are told that nobody is there. The page itself may be gone too, so the page keeps what `Net.lodge` gives it (`src/main/saves.ts`), and the menu offers the host *Back to room*: with the same key they are the same person to everyone waiting (`reopen`).
- **Whoever gives up on a room may be entering another.** After every `await` on the way in, check that the room is still the one you are in (`assertStillIn` in `src/net/entering.ts`).
- **Nobody is thrown out for good.** After `AWAY` without a word the computer plays (`ai`). Whoever is back, even after closing the page, asks the relay for the turns after their own copy (`sync`), runs through them, and gets their seat with `me`, the reverse of `ai`. The page keeps that copy in `localStorage` (`saveOnlineWar`), and the menu offers it as *Rejoin room*.
- **The relay may forget the war at any time**, because it keeps it only in memory: a new version goes live, or everyone was away. Whoever has the most of it then opens it again (`need`, `open`). From there on it may differ from what others saw, which is what `eras` keep track of.
- **A copy that does not fit** (`old`, `off`) is replaced by another player's, sent as letters (`src/net/rescue.ts`).
- **Trust nothing:** a state from another player must pass `isCopyOf` (`src/net/copy.ts`), because parts of it reach the page.
- **Teams:** the lobby sends only the mode and each person's side. `Net.teams` works out everyone's team from that, the same in every browser.
- **What is sent** is in `src/protocol.ts`, for the pages and the server alike, and what the server keeps for itself in `worker/types.ts`.
- **Changing the messages:** pages stay open for days, so old and new ones meet in a room. Raise `VERSION` in `src/net/limits.ts` when they can no longer play together.
- **A rematch** (`rematch`) stays in the room of the war that ended. Whoever is still on the end screen has no seat in it until they ask (`again`), or a computer would soon play for them. The relay refuses a new war while somebody is still in the old one (`isWarOver` in `worker/room.ts`), so the host's page asks again for a while (`openAgainSoon`).
- **Connection limit:** the relay limits new connections from one address (`JOINS` in `wrangler.jsonc`), which is why every test on the real Worker starts a relay of its own.
