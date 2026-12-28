# How the rules work

For whoever changes the game. Players have a shorter page in the game itself (`public/guide.js`).

Names in `code` are settings in `RULES`, at the top of `public/sim.js`, unless another place is given. That is also where the exact numbers are.

## Fighting

- Fights are Risk dice: two troops roll, and the lower one falls.
- A second die, of which the better counts, comes from a castle, higher ground, a run-up (`charge`), a hit from behind (`flank`) or a last stand. Two reasons are no better than one (`mostDice`).
- A tie goes to a hit from behind, else to whoever stands still, unless they are being charged.
- Idle troops help anything of theirs under attack within `troop.help` of their post, then walk back. With nothing to defend they pull down rival walls within `troop.raze`, at half the speed of an ordered attack.

## Buildings and walls

- `barracks.spawnHours` sets how fast troops are trained, `captureHours` how long a takeover lasts, and `wall.hp` how strong a wall is.
- Nobody is trained in a building while rivals are taking it.
- Walls lose a third of their strength (`wall.wear`) every dawn, so one in the open lasts three days. Those round a base of your own side (`Sim.rings`) stand until the endgame.

## Days and nights

- At dawn every player gets `dailyWalls` walls and chooses one of the same two cards. The next day's two (`s.morrow`) are already drawn, and shown below the choice.
- The last third of the day, from hour `evening`, is night. In a war it is only a picture. In the campaign the Beekeeper's troops sleep through it.
- Playing alone, the war can be paused or run at half, normal or two and a half times speed. Online it always runs at normal speed.

## The map

- Each war draws a shape (`SHAPES`: plains, valley, island, bay, narrows, headlands, great lake, inland sea) and a climate (`CLIMATES`: meadow, forest, highland, lakes). Maps for four or more are often mixed, with a different region between each two bases.
- Every player gets the same hills, forests and small lakes in the same places as seen from their base, except where water is in the way. Bays only bite in halfway between two bases.
- **Rivers** slow troops to `troop.wade` of their speed. Orders go round by a bridge when that is quicker.
- **Hills:** whoever stands on a higher ring (`hill.rings`) rolls an extra die. Climbing goes at `hill.up` of the usual speed and coming down at `hill.down`. Crossing a hill takes hardly longer than going round it.
- **Forests** (`wood`) hide who is inside until rivals are `spot` away. That is enough for an ambush, since whoever has walked past is hit from behind.
- **Lakes and the sea** (`water`) are too deep to enter without a boat. Troops find the quickest way round.

## Harbours and boats

- A harbour (`harbour`) stands on a shore and is captured like any other building. It cannot be built, because on most maps walking round costs next to nothing.
- Troops sent across the water sail by themselves from a harbour of their side when that is quicker: `board` seconds to get in, then `speed` times as fast as walking.
- Afloat they never roll an extra die, so a landing wants an empty shore.
- Harbours stand on the inland sea and on most great lakes: one near each base, or none if a boat would not save everybody a real walk (`gain`).

## Crates and wagons

- Crates (`supply`) parachute onto ground two players can reach, leaning towards whoever is behind. They hold reinforcements, an airstrike (`strike`), double time or turncoats.
- A wagon (`wagon`) is too heavy to open. Whoever has its ring to themselves for `hitch` seconds walks it to their nearest base, where `troops` climb out.
- A fight in the ring stops the wagon, and whoever drives the others off takes it to their own base instead. `Sim.whither` says where it will be, for heading it off.
- Wagons come only in wars that began with four players or more (`from`).

## Strong and weak

- **The crown** (`crown`) marks the strongest player: taking one of their buildings brings troops on the spot. It takes three sides, or a duel: a war of two from the start.
- **In a duel** the weaker player's buildings train up to 15% faster (`behind`), so that the first lucky fight does not settle it.
- **A last stand** (`stand`) goes to someone outnumbered at their last base: an extra die near it and a mended gate, for a day.

## The endgame

It keeps a war from stalling (`final`).

- It begins once two sides are left, but not before `final.from` full days. A stand-off between more sides gets it after `final.late` days, so on Day 9 at the latest, with a warning the morning before.
- Takeovers go twice as fast. Nobody is given free walls at dawn (the walls card still comes up), and all walls, base walls too, lose half their strength.
- A siege crate lands about equally far from every side, soon after and then every dawn, announced half a day ahead. Holding its ring brings 20 troops and a day of siege power (`Sim.sieging`): walls break four times as fast, and takeovers twice as fast again.
- Anyone may concede, from the menu under the clock. In a team the others fight on.

## Teams

- Online, a room can play free for all, in two teams (computers fill up the smaller) or together against the computers.
- Teammates never fight. They share castles and what they see, walk through each other's walls, help each other's troops nearby and carry on each other's takeovers. Troops, buildings and the morning choice stay each player's own.
- Their bases are next to each other. The last team standing wins, including anyone who fell on the way.

## The computers

- Each has a temper (`TEMPERS` in `ai.js`): a raider, a warlord, a builder, a warden, a prowler, an engineer or a looter, never two alike while there are enough to go round.
- They remember who last took something from them, and on normal and hard they break off a lost attack. On hard they also attack from two sides, and count who is already on the way before sending more.

## The campaign

One story in twenty-two missions and five chapters (`campaign.js`), each opened by winning the one before. Everything in the game gets a mission of its own before the last one has them all.

- There is no difficulty to choose. Each mission has its own strength (`push`), and how you have been doing (`form`) makes it a little easier or harder.
- In most missions friends fight on your team. The characters have minds of their own instead of tempers.
- Two missions are `real`: ordinary wars by the ordinary rules, where each character plays by a temper (`Sim.tale` is false for them).
- In the others no wall wears and no endgame comes, except that `hammer` borrows both the wear and the siege crates. Wagons come only when a mission sends one.

What a character can do, and what friends teach you:

| Setting | Who has it | What it does |
| --- | --- | --- |
| `quick` | The Magpie | Opens crates `supply.quick` times as fast |
| `mends` | The Mason and the Duchess | Broken walls come back at dawn, except within `mend.clear` of a rival |
| `pace` | Anyone | How fast they train |
| `sails` | The Captain | Boards at once, and fights as well afloat as ashore |
| `hauls` | The Postmaster | Brings wagons home twice as fast |
| `drill` | You, taught by the Major | Needs a shorter run-up to charge |

A crate with an `own` belongs to that player's hoard: they guard it, never open it, and it does not go away. `s.wade` puts a map's river in flood.

## Trying things out

- **Leave something out:** set `river.on`, `bridge.on`, `wood.on`, `hill.on`, `supply.on`, `water.lakes`, `water.coast` or `neutrals` to `false`.
- **Ask for a war:** `Sim.create({ shape, climate })` for a kind of map, `Sim.create({ teams: [0, 0, 1, 1] })` for teams.
- **Add a building:** add it to `RULES`, and `blockedAt` handles the rest of placement. Give it a shape in `render.js` and a card in `KIT` in `main.js`.
- **Keep it repeatable:** online play needs `sim.js` and `ai.js` to come out the same in every browser, so no `Math.random`, `Math.sin` and friends, `**` or clocks. Use `Sim.rnd`, `Sim.sin`, `Sim.cos` and `Sim.atan2`.
- **Judge a change:** see [test/METRICS.md](../test/METRICS.md).
