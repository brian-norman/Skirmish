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

-- Multiplayer sessions per day (a room playing again is a new session). "people" is how many sat down in each, on average.
-- A room with one person and only computers is left out.
SELECT day, count(*) AS sessions, round(avg(people), 1) AS people
FROM (SELECT war, date(min(started), 'unixepoch') AS day, max(people) AS people FROM wars WHERE mode IN ('online', 'teams') AND people > 1 GROUP BY war)
GROUP BY day ORDER BY day DESC LIMIT 30;

-- Solo win rate by number of rivals and difficulty. "even_odds" is what pure luck would give.
SELECT rivals, level, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent, round(100.0 / (rivals + 1), 1) AS even_odds, round(avg(days), 1) AS days
FROM wars WHERE mode = 'solo' AND won IS NOT NULL
GROUP BY rivals, level ORDER BY rivals, CASE level WHEN 'easy' THEN 1 WHEN 'normal' THEN 2 ELSE 3 END;

-- Campaign: tries and win rate for each mission and difficulty
SELECT mission, level, count(DISTINCT player) AS players, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent
FROM wars WHERE mode = 'campaign' GROUP BY mission, level ORDER BY mission, level;

-- Online: how often a person (not a computer) wins, by people and computers in the war
SELECT people, rivals + 1 - people AS computers, level, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent, round(100.0 / (rivals + 1), 1) AS even_odds
FROM wars WHERE mode = 'online' GROUP BY people, computers, level ORDER BY people, computers;

-- Online in teams: how often a person's team wins. "others" is everyone else in the war, teammates included, so there are no even odds to compare with.
SELECT people, rivals AS others, level, count(won) AS finished, round(100.0 * avg(won), 1) AS win_percent
FROM wars WHERE mode = 'teams' GROUP BY people, others, level ORDER BY people, others;

-- Wars given up: started over a day ago and never finished
SELECT mode, rivals, level, count(*) AS started, sum(ended IS NULL) AS given_up, round(100.0 * sum(ended IS NULL) / count(*), 1) AS percent
FROM wars WHERE started < unixepoch() - 86400 GROUP BY mode, rivals, level ORDER BY mode, rivals, level;

-- Does practice help? Solo win rate by how many solo wars that player had already finished
SELECT CASE WHEN nth = 1 THEN '1st' WHEN nth <= 3 THEN '2nd-3rd' WHEN nth <= 10 THEN '4th-10th' ELSE 'later' END AS war_number, count(*) AS finished, round(100.0 * avg(won), 1) AS win_percent
FROM (SELECT won, row_number() OVER (PARTITION BY player ORDER BY ended) AS nth FROM wars WHERE mode = 'solo' AND won IS NOT NULL)
GROUP BY war_number ORDER BY min(nth);
