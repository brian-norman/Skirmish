---
paths:
  - "tools/lab/lab.ts"
  - "tools/lab/lab/**"
  - "tools/lab/metrics.ts"
  - "tools/lab/metrics/**"
  - "tools/lab/strategies.ts"
  - "tools/lab/strategies/**"
  - "tools/lab/improve.ts"
  - "tools/lab/balance.ts"
---

# Judging the game

A war should be **short, dramatic and fair**, and no two alike. `metrics.ts` says what each measure means, why it matters and what it should be. `node tools/lab/improve.ts` runs them all and lists what misses its aim; the first lines of `lab.ts` have the other ways to ask.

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
- Whether a rule is missed takes two questions: `lab.ts` for whole wars, and `test/unit/fights/` for what a person could do with it and computers do not.
- In a `--mod` file use `Sim.rnd(s)`, never `Math.random`. If it changes `RULES`, put them back in `start(s)`.

## Many ways to win

A new mechanic should add a way to win without making another pointless. `strategies.ts` is a catalog of plans people are likely to follow, and `--suite strategies` sets them against each other.

- **Settled field:** beating plans nobody would choose proves nothing, so the lab first lets everyone drift to what wins until nobody wants to change, and counts what is still worth playing there.
- **Controls:** `aimless` must win little, or choices mean nothing. `turtle` must be poor, but not hopeless.
- **A mechanic is worth having** when *Viable strategies* and *Real choices* go up, no plan goes from viable to weak, and the scorecard holds. Its own plan shows as `NEW`.
- **A weak plan may only be a weak script.** Improve the script before the rule.
- **A strong plan may owe it to something else.** Take its mechanic away with a stripped copy (`--mod`, `strategies`) and see what is left.
- Never add near copies to raise a count, and do not compare numbers from different catalogs. A match-up of 8 wars says very little.

## Real wars

`node tools/lab/lab.ts --real wars.json --level normal` judges the wars people played. The last question in `worker/queries.sql` fetches them.

- *In doubt* is coarser there, as win chances are looked at once a day. A loser leaves before the end, so length, *In doubt* and *Comebacks* come from wars they won.
- **The best sign of fun** is how often a war is followed by another within ten minutes (`queries.sql`). If an idea does well in the lab and people play again less often, the people are right.
