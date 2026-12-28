---
paths:
  - "public/net.js"
  - "public/relay-client.js"
  - "worker/relay.mjs"
  - "test/net.js"
  - "test/relay.js"
  - "test/room.js"
---

# Online play

The comments at the top of `net.js` and `relay.mjs` say how players keep in step and what the relay does.

- **Nobody is thrown out for good.** A player who has missed too much, was replaced by the computer or closed the page goes through `fall` or `resume`:
  1. They ask the leader for the state (`want` in their presence).
  2. They get it as letters (`feed`, `load`).
  3. The command `me`, the reverse of `ai`, gives them their seat back.
- **Nobody left to ask:** `carry` goes on from the player's own copy, which `main.js` keeps in `localStorage` (`saveRoom`). The menu offers it as *Rejoin room*.
- **Trust nothing:** a state from another player must pass `sane`, because parts of it reach the page.
- **Teams:** the lobby sends only the mode and each person's side. `Net.teams` works out everyone's team from that, the same in every browser.
- **Connection limit:** the relay limits new connections from one address (`JOINS` in `wrangler.jsonc`), which is why `test/relay.js` starts two relays.
