# What we are aiming for

A war should be **short, dramatic and fair**, and no two alike. This page says what each word means as a number, and `lab.js` measures it. `metrics.js` holds the same definitions as code; change both together.

    node test/improve.js                    # everything on one page, and what misses its aim
    node test/lab.js                        # scorecard for four players
    node test/lab.js 2,3,6 --shapes         # other sizes, and length by kind of map
    node test/lab.js 2,4 --shape sea        # one kind of map only
    node test/lab.js --set crown.lead=1.1   # today's rules against a change, on the same maps
    node test/lab.js --mod idea.js          # a rule that does not exist yet
    node test/lab.js --vs origin/main              # these files against another commit
    node test/lab.js --suite skill          # also styles, cards
    node test/lab.js 2,4 --suite strategies # how many ways of playing are worth it? See Many ways to win

## How to decide

1. **Raise the drama, or the variety.** *In doubt* is the number to push up first, then *Days with a twist*, then *Rivals apart*. A change is worth having when it clearly raises at least one of the three and clearly lowers none of them, even inside its aim: small losses add up.
2. **Push nothing else out of its aim.** Length, fairness and the other measures are limits, not goals: inside the aim is good enough, and a change that moves one from inside to outside is not worth it however dramatic it is.
3. **Believe only clear differences.** `BETTER` and `WORSE` mean the 95% range of the change leaves out zero. `same?` means the wars played cannot tell, so play more (`--wars`), not that nothing changed. A report has so many measures that about every second one shows a false `BETTER` or `WORSE`, so repeat either on more wars before it decides anything.
4. **Then play it.** Computers do not get bored, surprised or annoyed. The lab can show that an idea does harm; only people can say it is fun.

There is no single overall score on purpose: it would let a gain in one hide a loss in another.

## Short

Minutes at normal speed. More rivals mean a bigger map, so the aim grows with them.

| Rivals | Players | Typical war | One in ten may be longer than |
| --- | --- | --- | --- |
| 1 | 2 | 2.5–5 min | 7.5 min |
| 2 | 3 | 3.5–6.5 min | 9.8 min |
| 3 | 4 | 4.5–8 min | 12 min |
| 4 | 5 | 5.5–9 min | 13.5 min |
| 5 | 6 | 6.5–10 min | 15 min |
| 6 | 7 | 7–11 min | 16.5 min |
| 7 | 8 | 7.5–12 min | 18 min |

| Measure | Exactly | Aim |
| --- | --- | --- |
| Typical war | The median length | See above |
| Long war (1 in 10) | The length that nine wars in ten stay under | 1.5 times the top of the typical range |
| Big maps against small | Median length on the third of maps with the longest walk between neighbouring bases, divided by the median on the third with the shortest. Same number of players | At most 1.35× |

## Dramatic

Most of these rest on **win chance**: how likely each player is to win at a given moment. It is learnt from how the simulated wars really ended, from everyone's troops, buildings and castles compared with everyone else's. The report shows whether it can be trusted: in *win chances, said → came true*, the two numbers of each pair should be close. Expect the last pair to be a few points timid (88% said, 90–94% came true), so *In doubt* reads slightly high; that is the same on both sides of a comparison.

| Measure | Exactly | Why | Aim |
| --- | --- | --- | --- |
| **In doubt** | How far into the war the winner's chance was last below 80%, as a share of its length | After that everyone is going through the motions | 60–85%, in a duel 50–85% |
| **Days with a twist** | Share of full days in which somebody's win chance moved by 15 points or more between one dawn and the next. With more than four players, by 60% of an even chance: 10 points with six, 7.5 with eight | A flat middle shows up here, and in the day-by-day table | At least 50% |
| Changes of favourite | How often a new player becomes the likeliest winner, by 10 points or more | The story has turns | At least 2 a war, in a duel 1 |
| Comebacks | Share of wars whose winner had, at some point after the first day, less than half of an even chance (under 12.5% with four players) | Too few: falling behind is the end. Too many: the opening does not matter | 15–40%, in a duel 10–30% |
| Dead air | Share of players' time in stretches of 15 seconds or more when nothing happened to them: no fight, loss, takeover or crate | Boredom | At most 5% |
| **Rivals apart** | How differently two players at one table play, over eleven traits such as walls, crates and attacks at once. 1.0 is the gap that luck makes between equal computers | Every war should have its own cast. `cast.js` looks at each temper | At least 1.15× |
| Hopeless | Seconds a loser plays on, on average, after their chance fell for good below a fifth of an even one (5% with four players) | Losing is fine, waiting to lose is not | At most a day, 45 s |

## Fair

| Measure | Exactly | Aim |
| --- | --- | --- |
| Out before Day 4 | Share of players knocked out in the first three days. Not for duels | At most 5% |
| Never ends | Share of wars still going on Day 26 | At most 1% |
| Seats | How often luck alone would spread the wins between seats as unevenly as this | More than 1% of the time |
| Skill (`--suite skill`) | Wins of one hard computer among normal ones, against an even share. Better play should win more, not always | 1.3–2.5 times (four or more), 1.25–2.1 (three), 1.2–1.6 (duel) |
| Styles (`--suite styles`) | A rusher, a turtle, a builder and a scavenger at one table | Each 0.6–1.5 times an even share. The turtle 0.2–0.9: sitting still must be the worst plan, but not a hopeless one |
| Cards (`--suite cards`) | Four computers, each always choosing one kind of morning card | Each 0.6–1.5 times an even share, so that every card is a real choice |

## Many ways to win

A new mechanic should add a way to win without making another one pointless. `strategies.js` is a catalog of plans people are likely to follow, each a script the computer plays, and the suite sets them against each other:

    node test/lab.js 2 --suite strategies                     # duels, every plan against every other: 8 wars a pair, or --wars
    node test/lab.js 4 --suite strategies                     # tables of four drawn by lot: 120, or --wars
    node test/lab.js 2 --suite strategies --set crown.on=false  # before and after a change. Also --mod and --vs
    node test/lab.js 2 --suite strategies --only rusher,warden  # a close look at a few, while writing them

Counting plans that win *against everyone alike* is not enough, since beating plans nobody would choose proves nothing. So the lab first works out the **settled field**: people drift to what wins (twice as many pick a plan that wins 60% of its duels as one that wins 50%) until nobody wants to change.

| Measure | Exactly | Why | Aim |
| --- | --- | --- | --- |
| **Viable strategies** | How many plans still win at least 0.6 times an even share in the settled field (15% with four players; 0.7 with three; 0.8, so 40%, in a duel) | The number to push up | At least 75% of the catalog |
| **Real choices** | How many equally popular plans the settled field is worth: 6 plans of which one is played nearly always count as little more than 1 (the exponential of its entropy) | A count alone hides that everybody plays the same thing | At least 60% of the catalog |
| Best against the rest | What the best plan wins against the *others* in the settled field. Against itself anything is even | One plan must not always win | At most 1.5 times an even share (1.35 with three, 1.2 in a duel) |
| Counterplay (duels) | How far match-ups stray from what the general strength of the two explains, in points, less what luck adds | With none, there is one ladder and only its top matters. With some, the answer depends on who you face | At least 5 points |

Two **controls** guard against winning this game the wrong way. The easiest way to balance strategies is to make choices meaningless, so `aimless`, who picks cards and targets by lot, must win at most half an even share. `turtle` must be a poor plan, but not a hopeless one. Neither is counted.

**Weigh a new mechanic** by adding its strategy and comparing with the game before it: a plan is left out of games that lack a rule it `uses`, so the report shows it as `NEW`, and what it did to the others. It is worth having when *Viable strategies* and *Real choices* go up, nobody goes from viable to weak, and the measures of *Dramatic* and *Fair* hold.

**Add a strategy** as one entry in `CATALOG`: what it `uses`, how to recognise it (`shows`), how it leans on the ordinary computer (`mind`), and what it does by itself (`plan`). Common mixes of mechanics deserve one of their own. `lab.js check`, part of `npm test`, fails when `RULES` has an entry that no strategy uses and `AMBIENT` does not excuse. A rule tried with `--mod` can bring its own: return `strategies: [...]` beside `tick`. Changing one plan only replays the wars it is in.

**Where we stand**, with wagons and boats (normal computers, 8 duels a pair and 240 tables of four, plus the controls, so rough). The two plans built on wagons (`from`: four players or more) and the one built on boats (`only`: the inland sea) are left out elsewhere. The computers' tempers play no part here.

| | Duel | Four players | Duel at sea | Four at sea |
| --- | --- | --- | --- | --- |
| Viable strategies | 6 of 13 | 12 of 15 (without wagons 9 of 13) | 13 of 14 | 13 of 16 |
| Real choices | 9.9 | 9.7 (9.4) | 12.8 | 11.8 |
| Best against the rest | 1.28×: too strong | 1.60× (1.34×, not settled) | 1.09× | 1.45× |
| On top | scavenger, warden | kingslayer, allrounder | bomber, scavenger | boomer, scavenger |
| Weak | rusher, finisher, ambusher | vulture, ambusher, bomber | rusher | seafarer, vulture, allrounder |

The carter (17%) and the highwayman (18%) are viable with four players. The seafarer is viable in a duel (52%) and not with four (4%): everybody sails when it is quicker, so boats are a tool for all rather than a plan by themselves.

**What to doubt:**

- **A weak plan may only be a weak script.** The first rusher here won 7% of its duels; with barracks built near its victim it won 33%, under the same rules. Try to write it better before touching the rules, and see whether it is weak with `--level hard` too.
- **A strong plan may owe it to something else.** Take its mechanic away and see what is left: before the change to hills the warden won 69% of its duels, but so did the same temperament without walls round its outposts, so that is boldness and not walls. The scavenger fell from 67% to 56% without its dash for crates, so that one is real. `--mod` with a stripped copy in `strategies` does this.
- *WHAT THEY DID* shows how each plan was really played, and a `note` says when a script does not do what its words say, or when two are so alike that they may be one plan counted twice. Never add near copies to raise a count.
- Numbers from different catalogs do not compare. Under `--set`, `--mod` and `--vs` both sides use the catalog as it is now.
- With few wars luck spreads the plans, so too few look viable and the best looks too good. More wars correct that. A single match-up of 8 wars says very little; *clearly loses to* lists only those beyond luck.

`fair.js` and `bias.js` look closer at seats, `idle.js` at someone who does nothing, `missions.js` at the campaign.

## Reading a report

- `ok` and `MISS` are settled. `ok?` and `MISS?` mean the range of what it *could be* crosses the edge of the aim, so more wars might change the answer.
- `could be` is a 95% range, from drawing the same number of wars again and again out of those played. For wins it is the usual range for a share.
- Under `--set`, `--mod` and `--vs` both sides play the same maps.
- A war always counts, however long it takes. Leaving out the slow ones would make every answer look shorter than it is.
- Every seed gives the same war on every computer. Wars are kept in `test/.lab` by a fingerprint of the rules, so asking for more only plays the new ones. Delete the folder whenever you like.

## Tried and dropped

Measured, and not worth trying again without a new reason. *Four* and *duel* are the number of players.

| Idea | What came of it |
| --- | --- |
| No last stand (`stand.on=false`) | More people out before Day 4 (2% → 5%), nothing better |
| No catching up (`behind.on=false`) | Over 300 duels no difference, over 1000 a clear one: *In doubt* 50% → 46%, on hard 51% → 47%, with fewer comebacks and more dead air |
| No crown (`crown.on=false`) | *In doubt* in a duel 49% → 42%, with four 78% → 75% |
| No siege crate | Computers do not miss it. But against somebody who walls themselves in and never comes out, 30 of 40 wars on easy never end, against 5. Without its powers, 10 |
| No faster takeovers in the endgame (`final.capture=1`) | *In doubt* 78% → 76%, fewer twists and more hopeless time |
| No turncoats | *Days with a twist* in a duel 53% → 49% |
| No double time | No difference beyond luck, but it is one line in the rules, and missions use it |
| No boats on the inland sea (`harbour.on=false`) | *Dead air* in a duel 6% → 12%, *In doubt* with four 79% → 69% |
| No wagons (`wagon.on=false`) | No difference beyond luck in 300 wars of four. As many plans are viable (12), but the two built on wagons are gone |
| More catching up (`behind.most=1.4`) | *In doubt* in a duel 47% → 53%, but the better player wins less than its aim |
| Walls that never wear (`wall.wear=0`) | Nothing gained, and more people out before Day 4 |
| No flanks (`flank.side=-2`) | No difference in the lab, because computers hardly use them. But in staged fights 20 against 26 from two sides fall from 80% to 25%, and 16 falling on 20 that pass their forest from 94% to 15%. Encircling and ambushes rest on this, so it stays |
| No rule for ties (tried without flanks) | 20 charging 20 win 90%, against 65% with the rule: standing your ground is worth nothing |
| More hands take a building faster | No difference beyond luck |
| Outnumbered troops run away | No difference beyond luck, and 3% of wars never ended |
| Only outposts, not bases, train nobody while being taken | The same, and harder to explain |
| The computer gathers before it attacks | Wins 0.84 times as often. Tempo is worth more |
| It answers marches it sees from afar | 0.73 times. It runs about and loses the initiative |
| It helps an outpost only if enough are near | Better by itself, but worse in a duel once it counts who is on the way (`tally`), which cures the same mistake |
| Raiding squads for every hard computer | Weaker with four players. It suits the raider alone |
| `nerve` 0.84 on hard | 1.10 times in a duel, 0.82 times with four |
| Night hides troops outside the light of buildings and crates | None of the 13 plans moved beyond luck in a duel (544 matched wars each), and five plans made for the dark did no better with it than without. No lasting gain in any measure, for normal or hard computers |
| The same, and the first blow out of the dark is an ambush | No difference beyond luck either. Whoever marches is charging already, and the two do not add up |
| A plan that creeps up at night and strikes from just outside the light | Wins 64% of its duels, but so does its temperament (`guard` 4, `nerve` 1.4) with no plan at all (62%), night or no night |
| Wagons in a duel | *Days with a twist* 56% → 49% at the speed they have now, 52% faster, and more hopeless time |
| Wagons with three players | Nothing gained, and *Rivals apart* 1.17 → 1.12 |
| Two or three wagons for each round of crates | Longer duels, more alike rivals, and no more twists |
| Faster wagons (`wagon.speed=26`) | Half as many are robbed (20 changed hands in 40 wars of four, 37 at 18), and *In doubt* does not move |
| Harbours to build | On 97% of the maps without a sea or a great lake a boat saves nobody a real walk (going round costs 1.02–1.11 times the straight line), so they would be a trap in the tray |
| Boats no faster than 1.2 times walking | The same within luck, but less to see |

## Rules taken out

Whether a rule is missed takes two questions: `lab.js` for whole wars, and `fights.js` for what a person could do with it and computers do not.

| Gone | What came of it |
| --- | --- |
| An extra die for the first blow out of a forest, and no charging in one | An ambush still wins 91% (94% before), because whoever has walked past is hit from behind |
| A shorter run-up downhill, rivers ending a charge, charging without a run-up in double time | Nobody could see them, and all were exceptions to be read about |
| No barracks or walls among the endgame's cards | No difference with two to six players or on hard, and somebody walled in is beaten as often (6 of 40 on easy never end, 5 before) |
| A third die, and one more against troops afloat | Fights in the open stay inside the ranges `fights.js` had before |

All of it together, over 400 wars: a duel does not change (*In doubt* 50% → 50%, *Days with a twist* 55% → 54%). With four, wars are a little shorter (5.9 → 5.5 min), *In doubt* goes from 82% to 78%, inside its aim, and *Rivals apart* from 1.09 to 1.12.

## Trying a rule that does not exist yet

`--mod` takes a file that acts on the state after every step, so an idea can be measured before it is built:

```js
// The weakest player opens crates twice as fast.
module.exports = Sim => ({ tick(s) {
  if (s.n % 30) return;
  const might = s.players.map(p => p.alive ? Sim.strength(s, p.id) : 0), top = Math.max(...might);
  for (const p of s.players) p.quick = might[p.id] < 0.6 * top;
} });
```

Use `Sim.rnd(s)`, never `Math.random`, or the same seed no longer gives the same war. If it changes `RULES`, put them back in `start(s)`.

## What it cannot see

- The players are computers, which plan little and never talk. They do not know about a rule tried with `--mod`, so its effect is only a first guess.
- Wars in teams and the campaign are not covered.
- The strategies never change their mind. People switch plans halfway, and find ones nobody put in the catalog.

## Real wars

The game reports how real wars went, anonymously (what exactly is listed in `.claude/rules/stats.md`), and the lab judges them by the same measures:

    npx wrangler d1 execute skirmish-stats --remote --json --command "SELECT * FROM wars WHERE mode = 'solo' AND seconds IS NOT NULL ORDER BY started DESC LIMIT 2000" > wars.json
    node test/lab.js --real wars.json --level normal

- Win chances come from the simulated wars, as real ones are too few to learn from. They are looked at once a day, at dawn, instead of every five seconds, so *In doubt* is coarser here, most of all in duels.
- Somebody who loses is gone before the war is over, so its length, *In doubt* and *Comebacks* come from wars they won.
- Some things only people can show, and `worker/queries.sql` asks for them: how often a war is followed by another within ten minutes, which is **the best sign of fun we have**, on which day people walk away, and how often they concede. If an idea does well in the lab and people play again less often, the people are right.
