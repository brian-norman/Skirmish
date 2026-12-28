# Skirmish

[![Deploy status](https://img.shields.io/github/check-runs/brian-norman/Skirmish/main?nameFilter=Workers%20Builds%3A%20skirmish&label=deploy)](https://github.com/brian-norman/Skirmish/commits/main)

**[Play it here: skirmish.briankn8.workers.dev](https://skirmish.briankn8.workers.dev/)**, alone or with up to eight people using a 4-letter room code.

A minimalist real-time war game. Plain HTML, CSS and JavaScript with nothing to compile: open `public/index.html` to play alone.

Playing alone, the menu button under the clock opens the controls that pause the war or run it at half, normal or two and a half times speed. On a keyboard: space, `s`, `1` and `2`. Online wars always run at normal speed.

Everything the browser needs is in `public/`. The logo is `icon.svg`; `icon.png` is the same picture at 180 px, square-cornered, for phone home screens and browsers without SVG icons. `worker/relay.mjs` is the small server that connects online players.

| File | Job |
| --- | --- |
| `sim.js` | The whole game as plain data plus `step()`. No DOM. All balance numbers are in `RULES` at the top |
| `ai.js` | Rival players. Uses the same commands a person has |
| `render.js` | Draws a state to a canvas |
| `main.js` | Input, camera, menus, room screen, saving |
| `songs.js` | The pieces of music as plain data: chords, tunes, drum patterns, and which pieces suit which kind of war |
| `music.js` | Plays them, building with the fighting, and makes every other sound: steel, stone, crates, birds, the touch of a button |
| `coach.js` | The first war: a small map, one gentle rival, five prompts to learn the controls, then a hint whenever there is a use for it |
| `tutorial.js` | Practice map with twelve tactics to try, for whoever wants them |
| `guide.js` | The rules on one page, opened from the menu or during a war. Takes its numbers from `RULES` |
| `faces.js` | The faces of the campaign's seven characters, drawn as SVG in the style of the map, in three moods |
| `campaign.js` | The campaign: one story in twenty-two missions, its seven characters, hand-made maps, and each mission's goal and script |
| `net.js` | Online rooms. Every player runs the same simulation and only commands are sent, over the relay. |
| `relay-client.js` | The browser's side of the relay |
| `stats.js` | Reports, anonymously, when a war starts and how it ends |

`sim.js` and `ai.js` must stay exactly repeatable for online play: no `Math.random`, `Math.sin` and friends, `**` or clocks. Use `Sim.rnd`, `Sim.sin`, `Sim.cos`, `Sim.atan2`.

In `RULES`: X is `barracks.spawnHours`, Y is `captureHours`, Z is `wall.hp`. Set `river.on`, `bridge.on`, `wood.on`, `hill.on` or `neutrals` to `false` to drop those.
Fights are Risk dice. A castle, higher ground, a run-up (`charge`), a hit from behind (`flank`) or a last stand earns a second die, and the better one counts. Two reasons are no better than one (`mostDice`). A tie goes to a hit from behind, else to whoever stands still, unless they are being charged. Idle troops help anything of theirs under attack within `troop.help` of their post, then walk back. With nothing to defend they pull down rival walls within `troop.raze`, at half the speed of an ordered attack.
Rivers slow troops to `troop.wade` of their speed; orders go round by a bridge when that is quicker. On a hill, whoever stands on a higher ring (`hill.rings`) rolls an extra die. Climbing goes at `hill.up` of the usual speed and coming down at `hill.down`. Walking along the slope or on the level top is like flat ground, and crossing a hill takes hardly longer than going round it. A forest (`wood`) does one thing: rivals cannot see who is inside until they are `spot` away. That is enough for an ambush, since whoever has walked past is hit from behind.
Each war draws a country: a shape (`SHAPES`: plains, valley, island, bay, narrows, headlands, great lake, inland sea) and a climate (`CLIMATES`: meadow, forest, highland, lakes). Maps for four or more are often mixed, with a different region between each two bases. `Sim.create({ shape, climate })` asks for a particular one.
Lakes and the sea (`water`) are too deep to enter without a boat. Troops find the quickest way round, bridges included. Set `water.lakes` or `water.coast` to `false` to drop them.
A harbour (`harbour`) is a building on a shore, captured like any other. Troops sent across the water sail from a harbour of their side by themselves when that is quicker: `board` seconds to get in, then `speed` times as fast as walking, straight to the best beach. Afloat they never roll an extra die, so a landing wants an empty shore. Harbours stand on *the inland sea*, a map made for them, and on most great lakes: one near each base, or none if a boat would not save everybody a real walk (`gain`). They cannot be built, because on any other map walking round costs next to nothing.
Every player gets the same hills, forests and small lakes in the same places as seen from their base, except where water is in the way. Bays only ever bite in halfway between two bases.
Online, a room can play free for all, in two teams (everyone picks one, and computers fill up the smaller) or together against the computers. Teammates never fight. They share castles and what they see, walk through each other's walls, help each other's troops nearby and carry on each other's takeovers, but each has their own troops, buildings and morning choice. Their bases are next to each other. The last team standing wins, including anyone who fell on the way. In code: `Sim.create({ teams: [0, 0, 1, 1] })`.
The strongest player wears a crown (`crown`): taking one of their buildings brings troops on the spot. It takes three sides or a duel, a war of two from the start. In a duel the weaker player's buildings also train up to 15% faster (`behind`), so that the first lucky fight does not settle it. Someone outnumbered at their last base makes a last stand (`stand`): an extra die near it and a mended gate, for a day.
Once two sides are left, and never before `final.from` full days, the endgame (`final`) begins, so that a war cannot stall. A stand-off between more sides gets it too, after `final.late` days, so at the latest on Day 9, with a warning the morning before. Takeovers go twice as fast, nobody is given free walls at dawn (the walls card still comes up) and all walls, base walls too, lose half their strength at dawn. A siege crate lands about equally far from every side, soon after and then every dawn, announced half a day ahead. Holding its ring brings 20 troops and a day of siege power (`Sim.sieging`): walls break four times as fast, and takeovers twice as fast again. Anyone may also concede, from the menu under the clock; in a team the others fight on. In the campaign it only comes in `real` missions (below), and `hammer` borrows its siege crates.
The campaign is one story in twenty-two missions and five chapters, each mission opened by winning the one before. Between them they use everything in the game: crates, woods, hills, bridges, boats, wagons, the crown, last stands and siege crates each get a mission of their own before the last one has them all. Two missions are `real`: ordinary wars by the ordinary rules (`Sim.tale` is false for them), where each character plays by a temper instead of a script. There is no difficulty to choose: each mission has its own strength (`push`), rising along the story, and how you have been doing (`form`) moves it a little, easier after a loss and harder after a win. In most of them friends fight on your team, run by `ai.js` and the mission's script. A player who is `quick` (the Magpie, and you once they join you) opens crates `supply.quick` times as fast, and a crate with an `own` belongs to that player's hoard: they guard it, never open it, and it does not go away. A player who `mends` (the Mason, the Duchess whose palace the Mason built, and you once the Mason joins you) gets broken walls back at dawn, except within `mend.clear` of a rival. A map can put its river in flood with `s.wade`, and everyone trains at their own `pace`. Whoever `sails` (the Captain) boards at once and fights as well afloat as ashore, whoever `hauls` (the Postmaster) brings wagons home twice as fast, and whoever has the Major's `drill` needs a shorter run-up to charge.
Walls lose a third of their strength (`wall.wear`) every dawn, so one out in the open lasts three days. Those round a base of your own side (`Sim.rings`) stand until the endgame. In the campaign no wall wears, except in `real` missions and in `hammer`.
Nobody is trained in a building while rivals are taking it.
The computers in an ordinary war each have a temper (`TEMPERS` in `ai.js`): a raider, a warlord, a builder, a warden, a prowler, an engineer or a looter, never two alike while there are enough to go round. They also remember who last took something from them, break off a lost attack and, on hard, attack from two sides and count who is already on the way before sending more. The campaign's characters have minds of their own instead, except in its `real` missions.
At dawn every player gets `dailyWalls` walls and chooses one of the same two things. The next day's two (`s.morrow`) are already drawn and shown below the choice.
The last third of every day is night (from hour `evening`): dusk falls over the ground, buildings somebody owns light up, and dawn breaks with the morning cards. In a war it is only a picture; in the campaign the Beekeeper's troops sleep through it. The tutorial has none, as its clock stands still.
Crates (`supply`) parachute onto ground two players can reach, leaning towards whoever is behind: reinforcements, an airstrike (`strike`), double time or turncoats. Set `supply.on` to `false` to drop them.
A wagon (`wagon`) comes down like a crate but is too heavy to open. Whoever has its ring to themselves for `hitch` seconds walks it to their nearest base (`haul` in `sim.js`): it moves by itself and those standing by go along, with no order to give. A fight in the ring stops it, and whoever drives the others off takes it to their own base instead. At the gate `troops` climb out. `Sim.whither` says where it will be, for heading it off. It only comes in wars that began with four players or more (`from`), and never in the first war. In the campaign it comes when a mission's script sends one, and in its `real` missions.
To add a building, add it to `RULES` and `blockedAt` handles the rest of placement; give it a shape in `render.js` and a card in `KIT` in `main.js`.

What goes online is a copy: `worker/build.js` puts `public/` in `dist/` and marks every script with one build code, so a browser handed a mix of old and new files while an update spreads notices and loads the page again. Wrangler runs it by itself before every deploy and in `npm run dev`.

## Putting it online with Cloudflare

One Cloudflare Worker serves the game and runs the rooms. It fits the Workers Free plan.

1. In the Cloudflare dashboard open **Workers & Pages**, choose **Create application**, then **GitHub**, and pick this repository.
2. Keep the project name `skirmish` (it must match `name` in `wrangler.jsonc`), leave the build command empty (`wrangler.jsonc` has its own) and the deploy command as `npx wrangler deploy`.
3. **Save and Deploy**. The game is then at `https://skirmish.<your subdomain>.workers.dev`, and every push to `main` updates it.

Friends open that address and type the 4-letter code, or use the host's **Copy link**. No accounts.

What free covers: 100,000 room requests a day, where 20 messages count as one, and 13,000 GB-seconds of room time. Measured here, a war with four people sends about 38 messages a second, so that is roughly 14 hours of four-player war a day across all rooms, or 8 hours with eight people. Past the limit, rooms stop working until midnight UTC; on the free plan nothing is charged. Solo play keeps working because plain files are not counted.

Someone who loses touch keeps trying to reconnect, and whoever closed the page finds *Rejoin room* in the menu for six hours. The leader then sends them the whole war (up to about 70 KB, as some 20 messages) and they take their colour back from the computer. If nobody is left in the room, their browser's own copy of the war goes on.

The relay itself stores nothing. It limits each connection's message size and rate, each address to about 40 new connections a minute, and each room to 12 connections, and it only accepts pages from its own address.

    npm install
    npm run dev                     # the game and its rooms on this computer

### Counting players and wars

The game can keep anonymous numbers in a D1 database, which the free plan includes. For your own copy of the game, give it your own database, or remove the `d1_databases` line from `wrangler.jsonc` to turn this off:

1. In the Cloudflare dashboard open **Storage & databases**, then **D1**, and create a database called `skirmish-stats`. Copy its ID.
2. In `wrangler.jsonc`, put the ID in the `d1_databases` line and push. The table makes itself when the first report arrives, and an older table gets new columns the same way.
3. To see the numbers, paste a question from `worker/queries.sql` into the database's **Console**: players a day, multiplayer sessions, win rates by rivals and difficulty, campaign missions, wars given up and where, real lengths, how often people play again, phones against desktops.

What is kept, for each person in each war: a random number standing for their browser, a random number for the war, whether it was played on a phone, a tablet or a desktop, whether it was the first war, solo, campaign, online or online in teams, how many people and rivals, the difficulty, the mission, when it started and ended, and the result (won, lost or conceded, with your team if you had one, days, duels won, captures). Also how the war went, so that real wars can be judged like simulated ones (`test/METRICS.md`): the kind of map, how long it ran, how long you played it, how long nothing happened to you, which morning cards you took and left, how many rivals were left, and everyone's number of troops and buildings at each dawn (not in teams). An unfinished war is reported when you look away from the page, at most once a day of the war, so it shows how far people get. No names, addresses or room codes. The practice map, branch previews, local copies and browsers driven by scripts are not counted. Anyone can send made-up reports, so take the numbers as a guide.

## Tests

    npm test                        # mixed.js (the build code), exact.js, teams.js, maps.js, cargo.js, relay.js (the real relay, attacked and played through), stats.js and the lab's own checks
    node test/balance.js 4 normal   # AI-only games: length, winners, speed
    node test/improve.js            # all the measures on one page, and what misses its aim. With --vs origin/main: what got better or worse
    node test/speed.js origin/main  # time for a step, against another commit
    node test/brains.js 2,4         # is the computer cleverer than on main? Both at one table
    node test/tune.js hard          # looks for better numbers for a level by itself
    node test/cast.js               # is each temper balanced, and can you tell it from the others?
    node test/lab.js                # is it short, dramatic and fair? Scorecards, and one set of rules against another. See test/METRICS.md
    node test/lab.js 2,4 --suite strategies  # how many ways of playing can win, and does one beat them all?
    node test/fights.js             # does good play beat numbers? idle troops, crates, old saves
    node test/cargo.js              # wagons and boats: hauling, robbing, sailing, landing, saving
    node test/maps.js                # every kind of map: nobody cut off or in the water, ways round lakes
    node test/missions.js           # can bots of different skill win each campaign mission, does idling lose them, and do they get harder?
    node test/campaign.js shots     # campaign screens, saving, winning and losing, in a real browser
    node test/bias.js               # is any seat or side favoured?
    node test/teams.js              # rules between teammates, and wars between teams of computers
    node test/idle.js               # how long does a player who does nothing last?
    node test/exact.js              # repeatable maths, and bad commands are ignored
    node test/music.js              # every piece and every sound: loudness, clipping, cost
    node test/endgame.js shots      # announcement with two sides left and with more, siege crate, conceding
    node test/first.js shots        # the first war: does following the coach win it? Then plays it, mouse and touch
    node test/lesson.js shots       # plays the practice map
    node test/net.js shots          # several players in one stand-in room
    node test/play.js shots         # real browser, mouse and touch (needs Playwright and an existing shots/ folder)
    node test/feel.js shots         # touch: flicks, pinches, taps, buzzes, on a phone
