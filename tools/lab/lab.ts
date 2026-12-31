// Is it short, dramatic and fair? Plays computer wars and judges them by the measures in metrics.ts (how to decide: .claude/rules/measuring.md).
//   node tools/lab/lab.ts                        scorecard for four players
//   node tools/lab/lab.ts 2,3,6 --wars 60        other numbers of players, and how many wars of each
//   node tools/lab/lab.ts --set crown.lead=1.1   today's game against the same wars with another rule value
//   node tools/lab/lab.ts --mod idea.mjs         or with a rule that does not exist yet: export default (Sim, AI) => ({ start(s), tick(s), strategies: [] })
//   node tools/lab/lab.ts --vs origin/main       the files as they are now against another commit
//   node tools/lab/lab.ts --suite skill          one hard computer among normal ones. Also: styles, cards
//   node tools/lab/lab.ts 2,4 --suite strategies every plan in strategies.ts against every other: how many are worth playing? --wars is per pair in a duel,
//                                           tables in all with more players. --only a,b shows just these, and works with --set, --mod and --vs like the scorecard
//   node tools/lab/lab.ts --shape mere           only one shape of map (SHAPES in sim.ts), with any of the above
//   node tools/lab/lab.ts --real wars.json       real wars, from the stats database, by the same measures. The end of worker/queries.sql says how to get the file
// Also --level easy|normal|hard and --shapes (length by kind of map). Wars already played with the same rules are kept in tools/lab/.lab,
// so asking again is free, and asking for more wars only plays the new ones.
//
// Where things are, in lab/:
//   arguments.ts        what was asked for
//   suites.ts, rule-sets.ts, tables.ts    how computers play, by which rules, and who meets whom
//   play-war.ts, recorder.ts, war-worker.ts    playing a war on a thread of its own, and writing down what happens
//   war-store.ts        having wars played, and keeping them
//   words.ts            numbers and verdicts as the reports show them
//   scorecard.ts, comparison.ts, shapes.ts, contest.ts, real-wars.ts    a report each
//   strategy-report.ts, strategy-comparison.ts, close-look.ts, played-plans.ts    the reports on strategies
import fs from 'node:fs';
import { readArguments, type Request } from './lab/arguments.ts';
import { closeLook } from './lab/close-look.ts';
import { comparison } from './lab/comparison.ts';
import { contest } from './lab/contest.ts';
import { realWarsReport, soloWars } from './lab/real-wars.ts';
import { gameWith, ruleSet, type RuleSet } from './lab/rule-sets.ts';
import { scorecard } from './lab/scorecard.ts';
import { lengthByShape } from './lab/shapes.ts';
import { strategyComparison } from './lab/strategy-comparison.ts';
import { strategyReport, type TableReport } from './lab/strategy-report.ts';
import { strategiesFor, tablesOf } from './lab/tables.ts';
import { warsAtTables, warsOf } from './lab/war-store.ts';

/** How many wars are enough for a first answer, by the number of players. */
const USUAL_WARS: Record<number, number> = { 2: 96, 3: 60, 4: 48, 5: 36, 6: 24, 7: 16, 8: 12 };
/** For strategies: of each pair in duels, and in all with more players. */
const USUAL_DUELS = 8;
const USUAL_TABLES = 120;

/** Ends with the exit code of a command that makes no sense. */
function refuse(complaint: string): never {
  console.error(complaint);
  process.exit(2);
}

/** The rules to judge, and those to compare them with if a comparison was asked for. */
function rulesFor({ vs, set, mod, shape }: Request) {
  const after = ruleSet({ set, mod, shape });
  const before = vs || set || mod ? ruleSet({ ref: vs, shape }) : null;
  return { before, after };
}

/** Judges wars that people played. */
async function judgeRealWars(file: string, { level }: Request) {
  const rows = soloWars(JSON.parse(fs.readFileSync(file, 'utf8')), level);
  for (const players of Object.keys(USUAL_WARS).map(Number)) {
    const played = rows.filter((row) => row.rivals === players - 1);
    if (!played.length) continue;
    const [simulated] = await warsOf([{ rules: ruleSet(), players, wars: USUAL_WARS[players], level }]);
    console.log(realWarsReport(played, simulated, level));
  }
  if (!rows.length) console.log(`no real solo wars on ${level} with the newer numbers in that file`);
}

/** Has strategies played against each other for every number of players, under every set of rules: a list of reports for each number. */
async function playStrategies({ players: playerCounts, wars, level, only }: Request, ruleSets: RuleSet[]) {
  const sets = playerCounts.map((players) =>
    ruleSets.map((rules) => {
      const strategies = strategiesFor(gameWith(rules).plans, players);
      const count = wars || (players === 2 ? USUAL_DUELS : USUAL_TABLES);
      const tables = tablesOf(strategies, players, count, only);
      return { rules, players, level, suite: 'strategies' as const, strategies, tables };
    }),
  );
  const records = await warsAtTables(sets.flat());
  return sets.map((group, i) =>
    group.map((set, j): TableReport => {
      return { ...set, rules: set.rules.name, wars: records[i * ruleSets.length + j] };
    }),
  );
}

/** Tells which strategies are worth playing. */
async function judgeStrategies(request: Request) {
  const { before, after } = rulesFor(request);
  const { only } = request;
  const { plans } = gameWith(after);
  const unknown = only?.find((id) => !plans[id]);
  if (unknown !== undefined) {
    refuse(`no strategy called ${unknown}. There are: ${Object.keys(plans).join(', ')}`);
  }
  if (only && request.players.some((players) => players > 2)) {
    refuse('--only is for duels: node tools/lab/lab.ts 2 --suite strategies --only ...');
  }
  for (const reports of await playStrategies(request, before ? [before, after] : [after])) {
    if (only) {
      const looks = reports.flatMap(({ rules, wars }) => only.map((id) => closeLook(id, wars, rules)));
      for (const look of looks.filter(Boolean)) console.log(look);
    } else if (reports.length > 1) console.log(strategyComparison(reports[0], reports[1]));
    else console.log(strategyReport(reports[0]));
  }
}

/** Judges ordinary wars, or those of another suite. */
async function judgeWars(request: Request) {
  const { players: playerCounts, level, suite, withShapes } = request;
  const { before, after } = rulesFor(request);
  const ruleSets = before ? [before, after] : [after];
  const sets = playerCounts.flatMap((players) =>
    ruleSets.map((rules) => ({
      rules,
      players,
      wars: request.wars || USUAL_WARS[players],
      level,
      suite,
    })),
  );
  const records = await warsOf(sets);
  if (suite) {
    sets.forEach(({ rules }, i) => console.log(contest(records[i], suite, level, rules.name)));
    return;
  }
  playerCounts.forEach((_, i) => {
    const wars = records.slice(i * ruleSets.length, (i + 1) * ruleSets.length);
    const latest = wars[wars.length - 1];
    if (before) {
      const compared = {
        before: { name: before.name, wars: wars[0] },
        after: { name: after.name, wars: latest },
      };
      console.log(comparison(compared, level));
    } else console.log(scorecard(latest, level));
    if (withShapes) console.log(lengthByShape(latest));
  });
}

/** Does what the command line asks. */
async function main() {
  const request = readArguments(process.argv.slice(2));
  if ('complaint' in request) refuse(request.complaint);
  if (request.real) await judgeRealWars(request.real, request);
  else if (request.suite === 'strategies') await judgeStrategies(request);
  else await judgeWars(request);
}

await main().catch((error: Error) => {
  console.error(error.message);
  process.exit(1);
});
