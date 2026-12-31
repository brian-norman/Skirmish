// The bots that play missions, and playing one war with them.
import * as Campaign from '../../../src/campaign.ts';
import type { MissionId } from '../../../src/campaign/state.ts';
import type { BuildOptions } from '../../../src/campaign/types.ts';
import * as Sim from '../../../src/sim.ts';
import type { State } from '../../../src/sim/types.ts';
import { playWhile, STEP_SECONDS } from '../playing.ts';
import { crates, hammer, mail, medal, pantry, parcels, siege, tea } from './escorting.ts';
import { build, byDistance, FOE, ME, ours, placeOf, type Situation, type Skill } from './hands.ts';
import { crowning, honey, orchard, parade, posts, stones, tower } from './holding.ts';
import { bridge, goForGoal, hill, masterpiece } from './one-goal.ts';

/** How to play each mission, by its id. Those that are not here are `real`, and the computer plays them. */
const PLANS: Partial<Record<MissionId, (situation: Situation) => void>> = {
  crates,
  posts,
  tea,
  hill: (situation) => goForGoal(situation, hill),
  stones,
  honey,
  parcels,
  bridge: (situation) => goForGoal(situation, bridge),
  siege,
  pantry,
  tower,
  orchard,
  mail,
  parade,
  medal,
  crowning,
  hammer,
  masterpiece: (situation) => goForGoal(situation, masterpiece),
};

/** A bot gives orders every two seconds. */
const STEPS_BETWEEN_ORDERS = 60;
/** The day after which a war counts as unfinished. */
const LAST_DAY = 16;
const LAST_DAY_OF_REAL_WAR = 40;
/** How sharply the computer plays for the player in a `real` mission. */
const SHARPNESS = { plain: 0.75, keen: 1.3 };

/** How a mission went. */
export interface Outcome {
  hasWon: boolean;
  /** How long it took. */
  days: number;
  /** The most troops the foe ever had. */
  foePeak: number;
  /** It was not over in time. */
  isUnfinished: boolean;
}

/** Takes a card in the morning: barracks, and for keen a castle on every third day. */
function chooseCard(s: State, skill: Skill) {
  const { offer } = s.players[ME];
  if (!offer) return;
  const wanted = skill === 'keen' && s.day % 3 === 2 ? 'castle' : 'barracks';
  Sim.choose(s, ME, offer.indexOf(wanted) === 1 ? 1 : 0);
}

/** One step of a bot. */
function play(s: State, skill: Skill) {
  if (s.players[ME].ai) return;
  chooseCard(s, skill);
  if (skill === 'idle' || s.n % STEPS_BETWEEN_ORDERS) return;
  const base = s.structs.find((struct) => struct.k === 'base' && struct.o === ME);
  if (!base) return;
  build(s, 'barracks', [base.x + 170, base.y]);
  const free = ours(s).filter((troop) => !troop.moving);
  const post = s.structs.filter((struct) => struct.o < 0).sort(byDistance(placeOf(base)))[0];
  PLANS[s.mission!.id]?.({ s, isKeen: skill === 'keen', free, base, post }); // it is a mission
}

/** Plays a mission to its end. `options`: its strength. */
export function playMission(id: MissionId, options: BuildOptions, skill: Skill, seed: number): Outcome {
  // With all that friends have taught by then.
  const done = Object.fromEntries(
    Campaign.MISSIONS.slice(0, Campaign.index(id)).map((mission) => [mission.id, 1]),
  );
  const s: State = Campaign.build(id, { seed, done, ...options });
  const isReal = s.mission!.real; // it is a mission
  if (isReal && skill !== 'idle') {
    Object.assign(s.players[ME], { ai: true, mind: 'you', sharp: SHARPNESS[skill] });
  }
  let foePeak = 0;
  const lastDay = isReal ? LAST_DAY_OF_REAL_WAR : LAST_DAY;
  const afterStep = () => {
    Campaign.step(s, STEP_SECONDS);
    play(s, skill);
    foePeak = Math.max(foePeak, Sim.troopCount(s, FOE));
    if (s.troops.some((troop) => !(troop.x > 0 && troop.y > 0))) throw new Error(`bad position in ${id}`);
  };
  playWhile(s, () => s.day < lastDay, { afterStep });
  return {
    hasWon: s.over === ME,
    days: s.t / Sim.RULES.daySeconds,
    foePeak,
    isUnfinished: s.over === null,
  };
}
