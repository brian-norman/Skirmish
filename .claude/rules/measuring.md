---
paths:
  - "test/lab.js"
  - "test/metrics.js"
  - "test/strategies.js"
  - "test/improve.js"
  - "test/balance.js"
---

# Judging the game

A war should be **short, dramatic and fair**, and no two alike. `metrics.js` says what each measure means, why it matters and what it should be. `node test/improve.js` runs them all and lists what misses its aim; the first lines of `lab.js` have the other ways to ask.

## How to decide

1. **Raise the drama, or the variety.** Keep a change that clearly raises *In doubt*, *Days with a twist* or *Rivals apart*, in that order of worth, and clearly lowers none of the three, even inside its aim: small losses add up.
2. **Push nothing else out of its aim.** The other measures are limits, not goals.
3. **Believe only clear differences.** `same?` means too few wars to tell, not that nothing changed. About every second report has a false `BETTER` or `WORSE`, so repeat either on more wars before it decides anything.
4. **Then play it.** The lab can show that an idea does harm; only people can say it is fun.

There is no overall score on purpose: it would let a gain in one hide a loss in another.

## Reading a report

- `ok` and `MISS` are settled. `ok?` and `MISS?` mean that more wars might change the answer. *Could be* is a 95% range.
- In *win chances, said → came true* the two numbers of each pair should be close, or the drama measures cannot be trusted. The last pair is always a few points timid.
- The players are computers, which plan little, never switch plans and do not know about a rule tried with `--mod`. Teams and the campaign are not covered.
- Whether a rule is missed takes two questions: `lab.js` for whole wars, and `fights.js` for what a person could do with it and computers do not.
- In a `--mod` file use `Sim.rnd(s)`, never `Math.random`. If it changes `RULES`, put them back in `start(s)`.

## Many ways to win

A new mechanic should add a way to win without making another pointless. `strategies.js` is a catalog of plans people are likely to follow, and `--suite strategies` sets them against each other.

- **Settled field:** beating plans nobody would choose proves nothing, so the lab first lets everyone drift to what wins until nobody wants to change, and counts what is still worth playing there.
- **Controls:** `aimless` must win little, or choices mean nothing. `turtle` must be poor, but not hopeless.
- **A mechanic is worth having** when *Viable strategies* and *Real choices* go up, no plan goes from viable to weak, and the scorecard holds. Its own plan shows as `NEW`.
- **A weak plan may only be a weak script.** The first rusher won 7% of its duels, and 33% once it built near its victim. Improve the script before the rule.
- **A strong plan may owe it to something else.** Take its mechanic away with a stripped copy (`--mod`, `strategies`) and see what is left.
- Never add near copies to raise a count, and do not compare numbers from different catalogs. A match-up of 8 wars says very little.

## Real wars

`node test/lab.js --real wars.json --level normal` judges the wars people played. The last question in `worker/queries.sql` fetches them.

- *In doubt* is coarser there, as win chances are looked at once a day. A loser leaves before the end, so length, *In doubt* and *Comebacks* come from wars they won.
- **The best sign of fun** is how often a war is followed by another within ten minutes (`queries.sql`). If an idea does well in the lab and people play again less often, the people are right.

## Rules that earn their place

Each was switched off and missed:

| Without | What got worse |
| --- | --- |
| Last stands | More people out before Day 4 |
| Catching up in a duel (`behind`) | *In doubt* 50% → 46%. It took 1000 duels to see; 300 showed nothing |
| The crown | *In doubt* in a duel 49% → 42% |
| Siege crates | Nothing between computers, but 30 of 40 wars against somebody walled in never end, against 5 |
| Faster takeovers in the endgame | *In doubt* 78% → 76%, fewer twists |
| Turncoats | *Days with a twist* in a duel 53% → 49% |
| Boats on the inland sea | *Dead air* in a duel 6% → 12%, *In doubt* with four 79% → 69% |
| Walls that wear | More people out before Day 4 |
| Flanks | Nothing in the lab, as computers hardly use them, but encircling and ambushes in `fights.js` rest on them |
| The rule for ties | Standing your ground is worth nothing: 20 charging 20 win 90%, against 65% |

Double time and wagons make no measurable difference. Missions use the first, and two plans are built on the second.

## Tried and dropped

Not worth trying again without a new reason. Add to it.

- **Rules**
  - More catching up (`behind.most` 1.4): more doubt, but the better player wins too little.
  - More hands take a building faster: no difference.
  - Outnumbered troops run away: no difference, and 3% of wars never ended.
  - Only outposts, not bases, train nobody while being taken: the same, and harder to explain.
  - Night hides troops, with or without an ambush bonus: no gain for any plan, even those made for the dark.
  - Exceptions about forests, slopes, rivers and charging, and a third die: taken out, and nobody could tell.
  - Barracks or walls among the endgame's cards: taken out, no difference.
- **Wagons and boats**
  - Wagons in a duel: fewer twists. With three players: more alike rivals. Two or three at a time: longer duels.
  - Faster wagons: half as many are robbed, and *In doubt* does not move.
  - Harbours to build: on 97% of maps without a sea or great lake a boat saves no real walk, so they would be a trap in the tray.
  - Slower boats: the same, with less to see.
- **The computer**
  - Gathering before it attacks: wins 0.84 times as often. Tempo is worth more.
  - Answering marches it sees from afar: 0.73 times. It loses the initiative.
  - Helping an outpost only if enough are near: worse in a duel once `tally` cures the same mistake.
  - Raiding squads for every hard computer: weaker with four players. It suits the raider alone.
  - `nerve` 0.84 on hard: better in a duel (1.10 times), worse with four (0.82).
