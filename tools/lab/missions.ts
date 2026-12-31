// Can the campaign's missions be won, and lost, and do they get harder? Bots of different skill play each one: node tools/lab/missions.ts [wars] [mission or foe]
//   idle   touches nothing and must always lose
//   plain  takes what is free, then throws everyone at the goal
//   keen   also flanks, spends what mornings bring, and waits for a proper army
// with whatever friends have taught you by then, at the mission's own strength (f0), after a run of losses (f-3) and on a roll (f1.5), see `form` in campaign.ts. To find the right `push`
// for a mission, try some: node tools/lab/missions.ts 8 masterpiece 1.4,1.8,2.2
// A `real` mission is an ordinary war, so there the computer itself plays for you: plain is one that thinks slowly, keen one that thinks well
// test/wars/missions.test.ts plays them all and fails if one cannot be won, or the story does not get harder.
//
// Where things are, in missions/:
//   hands.ts            what a bot can see and do
//   supplies.ts         how it goes for crates and wagons
//   one-goal.ts, holding.ts, escorting.ts    a plan for each mission
//   bots.ts             playing a mission
//   verdicts.ts         what must hold
import * as Campaign from '../../src/campaign.ts';
import type { MissionId } from '../../src/campaign/state.ts';
import type { AnyMission } from '../../src/campaign/types.ts';
import { farm, isHand, work } from './farm.ts';
import { playMission, type Outcome } from './missions/bots.ts';
import type { Skill } from './missions/hands.ts';
import { verdicts, type PlayedMissions } from './missions/verdicts.ts';

export { verdicts };

/** What each mission is played with: a bot, and how strong the mission is, a form such as `f-3` or a push such as `1.4`. */
const USUAL_TRIES = ['idle/f-3', 'plain/f0', 'plain/f-3', 'keen/f0', 'keen/f1.5'];
/** Doing nothing goes much the same every time. */
const MOST_IDLE_WARS = 4;

interface Job {
  mission: MissionId;
  /** One of the tries. */
  attempt: string;
  /** Which war of these it is. */
  index: number;
}

/** Plays one war. */
function playJob({ mission, attempt, index }: Job) {
  const [skill, strength] = attempt.split('/') as [Skill, string]; // as they are written here
  const options = strength.startsWith('f') ? { form: +strength.slice(1) } : { push: +strength };
  return playMission(mission, options, skill, 11 + index * 37);
}

interface Settings {
  wars?: number;
  /** A mission or a foe. */
  only?: string | undefined;
  /** Values of `push` to try, as `1.4,1.8`. */
  sweep?: string | undefined;
}

/** Has the bots play. */
export async function playMissions({ wars = 8, only, sweep }: Settings = {}): Promise<PlayedMissions> {
  const missions = Campaign.MISSIONS.filter(({ id, foe }) => !only || id === only || foe === only);
  const tries = sweep ? sweep.split(',').flatMap((push) => [`plain/${push}`, `keen/${push}`]) : USUAL_TRIES;
  // Real wars take longest, and farm.ts wants those first.
  const jobs = [...missions]
    .sort((a, b) => Number(Boolean(b.real)) - Number(Boolean(a.real)))
    .flatMap(({ id }) =>
      tries.flatMap((attempt) => {
        const count = attempt.startsWith('idle') ? Math.min(wars, MOST_IDLE_WARS) : wars;
        return Array.from({ length: count }, (_, index): Job => ({ mission: id, attempt, index }));
      }),
    );
  const outcomes = await farm<Job, Outcome>(import.meta.filename, jobs, { args: [] });
  const outcomesOf = ({ id }: AnyMission, attempt: string) =>
    outcomes.filter((_, i) => jobs[i].mission === id && jobs[i].attempt === attempt);
  return { missions, tries, outcomesOf };
}

/** Prints how every try went. */
function print({ missions, tries, outcomesOf }: PlayedMissions) {
  for (const mission of missions) {
    console.log(mission.id, mission.push);
    for (const attempt of tries) {
      const outcomes = outcomesOf(mission, attempt);
      const won = outcomes.filter(({ hasWon }) => hasWon).length;
      const days = outcomes.map((outcome) => outcome.days).sort((a, b) => a - b);
      const [shortest, middle, longest] = [days[0], days[days.length >> 1], days[days.length - 1]].map(
        (length) => length.toFixed(1),
      );
      const peak = Math.max(...outcomes.map(({ foePeak }) => foePeak));
      const unfinished = outcomes.filter(({ isUnfinished }) => isUnfinished).length;
      console.log(
        `  ${attempt.padEnd(12)} won ${won}/${outcomes.length}  days ${shortest} / ${middle} / ${longest}  rival's peak ${peak}${unfinished ? `  UNFINISHED ${unfinished}` : ''}`,
      );
    }
  }
}

/** Has the bots play, and prints how that went and what must hold. */
async function report([wars, only, sweep]: string[]) {
  const played = await playMissions({ wars: +wars || 8, only, sweep });
  print(played);
  // Other strengths than the usual ones say nothing about the campaign as it is.
  if (sweep) return;
  for (const { id, good, text } of verdicts(played)) {
    console.log(good ? 'ok  ' : 'FAIL', id ? `${id}: ${text}` : text);
    if (!good) process.exitCode = 1;
  }
}

if (import.meta.main) {
  if (isHand) work(playJob);
  else await report(process.argv.slice(2));
}
