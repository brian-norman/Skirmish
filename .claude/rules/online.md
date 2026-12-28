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

Every browser runs the same simulation and only commands travel (`net.js`). The relay knows nothing about the game.

- **The leader:** one player leads and orders the commands. If they leave, the others elect a new one.
- **Coming back:** nobody is thrown out for good. A player who has missed too much, was replaced by the computer or closed the page goes through `fall` or `resume`.
  1. They ask the leader for the state (`want` in their presence).
  2. They get it as letters (`feed`, `load`).
  3. The command `me`, the reverse of `ai`, gives them their seat back.
- **Nobody left to ask:** `carry` goes on from the player's own copy, which `main.js` keeps in `localStorage`.
- **Trust nothing:** a state from another player is checked by `sane`, because parts of it reach the page.
- **Teams:** the lobby sends only the mode and each person's side. `Net.teams` works out everyone's team from that, the same in every browser.
- **Connection limit:** the relay allows about 40 new connections a minute from one address, which is why `relay.js` (the test) starts two relays.
- **Rejoining:** whoever closed the page finds *Rejoin room* in the menu for six hours. The whole war is up to about 70 KB, sent as some 20 messages.
- **What the relay allows:** it stores nothing, limits each connection's message size and rate, takes 12 connections to a room, and only accepts pages from its own address.
