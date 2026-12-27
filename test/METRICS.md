# What we are aiming for

A war should be **short, dramatic and fair**. This page says what each word means as a number, and `lab.js` measures it. `metrics.js` holds the same definitions as code; change both together.

    node test/lab.js                        # scorecard for four players
    node test/lab.js 2,3,6 --shapes         # other sizes, and length by kind of map
    node test/lab.js --set crown.lead=1.1   # today's rules against a change, on the same maps
    node test/lab.js --mod idea.js          # a rule that does not exist yet
    node test/lab.js --vs origin/main              # these files against another commit
    node test/lab.js --suite skill          # also styles, cards

## How to decide

1. **Raise the drama.** *In doubt* is the number to push up first, then *Days with a twist*. A change is worth having when it raises at least one and lowers neither.
2. **Never pay for it with length or fairness.** These are limits, not goals: inside the aim is good enough, and a change that moves one from inside to outside is not worth it however dramatic it is.
3. **Believe only clear differences.** `BETTER` and `WORSE` mean the 95% range of the change leaves out zero. `same?` means the wars played cannot tell, so play more (`--wars`), not that nothing changed.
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

`fair.js` and `bias.js` look closer at seats, `idle.js` at someone who does nothing, `missions.js` at the campaign.

## Reading a report

- `ok` and `MISS` are settled. `ok?` and `MISS?` mean the range of what it *could be* crosses the edge of the aim, so more wars might change the answer.
- `could be` is a 95% range, from drawing the same number of wars again and again out of those played. For wins it is the usual range for a share.
- Under `--set`, `--mod` and `--vs` both sides play the same maps.
- A war always counts, however long it takes. Leaving out the slow ones would make every answer look shorter than it is.
- Every seed gives the same war on every computer. Wars are kept in `test/.lab` by a fingerprint of the rules, so asking for more only plays the new ones. Delete the folder whenever you like.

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

## Real wars

The game reports how real wars went, anonymously (what exactly is listed in `README.md`), and the lab judges them by the same measures:

    npx wrangler d1 execute skirmish-stats --remote --json --command "SELECT * FROM wars WHERE mode = 'solo' AND seconds IS NOT NULL ORDER BY started DESC LIMIT 2000" > wars.json
    node test/lab.js --real wars.json --level normal

- Win chances come from the simulated wars, as real ones are too few to learn from. They are looked at once a day, at dawn, instead of every five seconds, so *In doubt* is coarser here, most of all in duels.
- Somebody who loses is gone before the war is over, so its length, *In doubt* and *Comebacks* come from wars they won.
- Some things only people can show, and `worker/queries.sql` asks for them: how often a war is followed by another within ten minutes, which is **the best sign of fun we have**, on which day people walk away, and how often they concede. If an idea does well in the lab and people play again less often, the people are right.
