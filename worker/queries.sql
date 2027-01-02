-- Questions for the stats database. Paste one at a time into the Cloudflare dashboard:
-- Storage & databases > D1 > skirmish-stats > Console.
-- One row is one person in one war. "won" is 1, 0, or empty if they never finished. Days are UTC.
-- A "player" is a browser: the same person on a phone and a laptop counts as two.

-- Players and wars per day
SELECT date(started, 'unixepoch') AS day, count(DISTINCT player) AS players, count(DISTINCT war) AS wars
FROM wars GROUP BY day ORDER BY day DESC LIMIT 30;

-- Players in all, and how many came back on another day
SELECT count(*) AS players, sum(days > 1) AS came_back, round(100.0 * sum(days > 1) / count(*), 1) AS percent
FROM (SELECT player, count(DISTINCT date(started, 'unixepoch')) AS days FROM wars GROUP BY player);

-- Where players came from: the source of each player's first war that has one, then how those players got on.
-- "direct" is typed in, bookmarked, or a link whose site the browser did not name. Put ?from=name on a link to tell it apart. Wars from before sources were counted are left out.
SELECT f.source, count(DISTINCT w.player) AS players, count(DISTINCT CASE WHEN date(w.started, 'unixepoch') > date(f.at, 'unixepoch') THEN w.player END) AS came_back,
  count(*) AS wars, count(w.ended) AS finished
FROM wars w JOIN (SELECT player, source, min(started) AS at FROM wars WHERE source IS NOT NULL GROUP BY player) f ON f.player = w.player
WHERE w.source IS NOT NULL GROUP BY f.source ORDER BY players DESC;

-- Multiplayer sessions per day (a room playing again is a new session). "people" is how many sat down in each, on average.
-- A room with one person and only computers is left out.
SELECT day, count(*) AS sessions, round(avg(people), 1) AS people
FROM (SELECT war, date(min(started), 'unixepoch') AS day, max(people) AS people FROM wars WHERE mode IN ('online', 'teams') AND people > 1 GROUP BY war)
GROUP BY day ORDER BY day DESC LIMIT 30;

-- The first war, the one with a coach: how many finish it, win it, and go on to any other war? A person may play it more than once.
SELECT count(DISTINCT player) AS players, count(DISTINCT CASE WHEN ended IS NOT NULL THEN player END) AS finished, count(DISTINCT CASE WHEN won = 1 THEN player END) AS won,
  count(DISTINCT CASE WHEN EXISTS (SELECT 1 FROM wars n WHERE n.player = w.player AND n.mode <> 'first') THEN player END) AS played_on
FROM wars w WHERE mode = 'first';

-- Solo win rate by number of rivals and difficulty. "even_odds" is what pure luck would give.
SELECT rivals, level, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent, round(100.0 / (rivals + 1), 1) AS even_odds, round(avg(days), 1) AS days
FROM wars WHERE mode = 'solo' AND won IS NOT NULL
GROUP BY rivals, level ORDER BY rivals, CASE level WHEN 'easy' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END;

-- Is a level too hard, and why? How strong the last rival is when a solo war comes down to two: 1 is as strong as the player. Well above 1 means one rival swallows the rest.
SELECT rivals, level, won, count(*) AS wars, round(avg(theirs * 1.0 / max(own, 1)), 2) AS last_rival_strength, round(avg(at) / 60, 1) AS minutes_until_two FROM (
  SELECT rivals, level, won, CAST(two AS INTEGER) AS at, CAST(substr(two, instr(two, '.') + 1) AS INTEGER) AS own, CAST(substr(two, instr(two, '.') + 1 + instr(substr(two, instr(two, '.') + 1), '.')) AS INTEGER) AS theirs
  FROM wars WHERE mode = 'solo' AND two IS NOT NULL AND won IS NOT NULL)
GROUP BY rivals, level, won ORDER BY rivals, level, won;

-- Which characters are too much for people? Of the finished solo wars each was in, how many it ended by taking the player's base. An even share is about 100 / (rivals + 1).
WITH RECURSIVE one(level, beat, name, rest) AS (
  SELECT level, beat, NULL, tempers || ',' FROM wars WHERE mode = 'solo' AND won IS NOT NULL AND tempers IS NOT NULL
  UNION ALL SELECT level, beat, substr(rest, 1, instr(rest, ',') - 1), substr(rest, instr(rest, ',') + 1) FROM one WHERE rest <> '')
SELECT level, name, count(*) AS met, sum(beat IS name) AS beat_the_player, round(100.0 * avg(beat IS name), 1) AS percent FROM one WHERE name IS NOT NULL GROUP BY level, name ORDER BY level, percent DESC;

-- Campaign: how hard each mission is. "tries_per_win" should creep up along the story. Missions with a level are from when there was a choice.
SELECT mission, level, count(DISTINCT player) AS players, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent, round(1.0 * count(won) / nullif(sum(won), 0), 1) AS tries_per_win
FROM wars WHERE mode = 'campaign' GROUP BY mission, level ORDER BY mission, level;

-- Online: how often a person (not a computer) wins, by people and computers in the war
SELECT people, rivals + 1 - people AS computers, level, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent, round(100.0 / (rivals + 1), 1) AS even_odds
FROM wars WHERE mode = 'online' GROUP BY people, computers, level ORDER BY people, computers;

-- Online in teams: how often a person's team wins. "others" is everyone else in the war, teammates included, so there are no even odds to compare with.
SELECT people, rivals AS others, level, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent
FROM wars WHERE mode = 'teams' GROUP BY people, others, level ORDER BY people, others;

-- Wars given up: started over a day ago and never finished. "replaced" are those among them left for a new war, which is a restart rather than somebody leaving the game.
SELECT mode, rivals, level, count(*) AS started, sum(ended IS NULL) AS given_up, sum(ended IS NULL AND quit IS 'new') AS replaced, round(100.0 * sum(ended IS NULL) / count(*), 1) AS percent
FROM wars WHERE started < unixepoch() - 86400 GROUP BY mode, rivals, level ORDER BY mode, rivals, level;

-- Does practice help? Solo win rate by how many solo wars that player had already finished
SELECT CASE WHEN nth = 1 THEN '1st' WHEN nth <= 3 THEN '2nd-3rd' WHEN nth <= 10 THEN '4th-10th' ELSE 'later' END AS war_number, count(*) AS finished, round(100.0 * avg(won), 1) AS win_percent
FROM (SELECT won, row_number() OVER (PARTITION BY player ORDER BY ended) AS nth FROM wars WHERE mode = 'solo' AND won IS NOT NULL)
GROUP BY war_number ORDER BY min(nth);

-- Are real wars as short as test/metrics.js asks? Minutes of the game's own time, so pauses do not count. Older rows only know the day they ended on.
-- Only a war you won was seen to its end, so those are set against the aims ("too_long" should be under 10). A lost one says how long people last.
SELECT rivals, level, sum(won) AS won, round(avg(CASE WHEN won = 1 THEN coalesce(seconds / 60.0, 0.75 * (days - 0.5)) END), 1) AS minutes_won,
  CASE rivals WHEN 1 THEN '2.5-5' WHEN 2 THEN '3.5-6.5' WHEN 3 THEN '4.5-8' WHEN 4 THEN '5.5-9' WHEN 5 THEN '6.5-10' WHEN 6 THEN '7-11' ELSE '7.5-12' END AS typical_aim,
  round(100.0 * avg(CASE WHEN won = 1 THEN coalesce(seconds / 60.0, 0.75 * (days - 0.5)) > CASE rivals WHEN 1 THEN 7.5 WHEN 2 THEN 9.75 WHEN 3 THEN 12 WHEN 4 THEN 13.5 WHEN 5 THEN 15 WHEN 6 THEN 16.5 ELSE 18 END END), 1) AS too_long,
  round(avg(CASE WHEN won = 0 THEN coalesce(seconds / 60.0, 0.75 * (days - 0.5)) END), 1) AS minutes_lost
FROM wars WHERE mode = 'solo' AND won IS NOT NULL GROUP BY rivals, level ORDER BY rivals, CASE level WHEN 'easy' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END;

-- Where do people give up on a war? The day they had reached when last seen, for wars never finished and over a day old. An early peak means a dull or confusing start.
SELECT rivals, level, seconds / 45 + 1 AS day, count(*) AS left_here FROM wars
WHERE mode = 'solo' AND ended IS NULL AND seconds IS NOT NULL AND started < unixepoch() - 86400 GROUP BY rivals, level, day ORDER BY rivals, level, day;

-- How do people leave a solo war, and were they losing? "new" replaced it with another war, "menu" went to the menu, "hidden" closed the page or looked away. Empty is from before this was counted.
-- "outnumbered" had less than half the troops of the strongest rival. Few "orders" a minute means somebody did not know what to do.
SELECT rivals, level, quit, count(*) AS wars, count(DISTINCT player) AS players, round(avg(seconds) / 60, 1) AS minutes, round(avg(acts * 60.0 / max(seconds, 1)), 1) AS orders_a_minute,
  round(100.0 * avg(CAST(stand AS INTEGER) * 2 < CAST(substr(stand, instr(stand, '.') + 1) AS INTEGER)), 1) AS outnumbered_percent
FROM wars WHERE mode = 'solo' AND ended IS NULL AND started < unixepoch() - 86400 GROUP BY rivals, level, quit ORDER BY rivals, level, quit;

-- The best sign of fun there is: how often is a finished war followed by another within ten minutes, after a win and after a loss?
SELECT rivals, level, won, count(*) AS finished, round(100.0 * avg(EXISTS (SELECT 1 FROM wars n WHERE n.player = w.player AND n.war <> w.war AND n.started BETWEEN w.ended AND w.ended + 600)), 1) AS played_again_percent
FROM wars w WHERE mode = 'solo' AND ended IS NOT NULL GROUP BY rivals, level, won ORDER BY rivals, level, won;

-- Phones against desktops, for the same kind of war. Compare only rows with the same mode, rivals and level, as people on phones may pick other wars.
-- "given_up_percent" leaves out wars from the last day, which may still be going on. Wars from before devices were counted are left out.
SELECT mode, rivals, level, device, count(DISTINCT player) AS players, count(*) AS started, round(1.0 * count(*) / count(DISTINCT player), 1) AS wars_each,
  round(100.0 * avg(CASE WHEN started < unixepoch() - 86400 THEN ended IS NULL END), 1) AS given_up_percent, round(100.0 * avg(won), 1) AS win_percent,
  round(avg(CASE WHEN ended IS NOT NULL THEN seconds END) / 60, 1) AS minutes
FROM wars WHERE device IS NOT NULL AND mode <> 'campaign' GROUP BY mode, rivals, level, device ORDER BY mode, rivals, level, device;

-- The same for the campaign, by mission
SELECT mission, device, count(DISTINCT player) AS players, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent, round(1.0 * count(won) / nullif(sum(won), 0), 1) AS tries_per_win
FROM wars WHERE mode = 'campaign' AND device IS NOT NULL GROUP BY mission, device ORDER BY mission, device;

-- Is one perk the only one worth taking? How often each is taken when it is dealt (an even share is 33.3), and how often those who took it win. Finished wars only for the wins.
-- Online, only what people chose themselves is counted, not what they got because time ran out or a computer played for them.
WITH RECURSIVE one(mode, won, nth, name, rest) AS (
  SELECT mode, won, 0, NULL, perk || ',' FROM wars WHERE mode IN ('solo', 'online', 'teams') AND perk IS NOT NULL
  UNION ALL SELECT mode, won, nth + 1, substr(rest, 1, instr(rest, ',') - 1), substr(rest, instr(rest, ',') + 1) FROM one WHERE rest <> '')
SELECT mode, name AS perk, count(*) AS dealt, sum(nth = 1) AS taken, round(100.0 * avg(nth = 1), 1) AS taken_percent, round(100.0 * avg(CASE WHEN nth = 1 THEN won END), 1) AS win_percent
FROM one WHERE name IS NOT NULL GROUP BY mode, name ORDER BY mode, taken_percent DESC;

-- Real wars for "node test/lab.js --real", which judges them by the measures in test/metrics.js. To save them as a file:
--   npx wrangler d1 execute skirmish-stats --remote --json --command "<this question>" > wars.json
SELECT mode, rivals, level, ended, won, gave, seconds, played, quiet, foes, map, picks, story FROM wars WHERE mode = 'solo' AND seconds IS NOT NULL ORDER BY started DESC LIMIT 2000;
