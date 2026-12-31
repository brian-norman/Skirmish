// What is said on the map: notices, what the characters say by the script, and their talk among themselves.
import * as Sim from '../sim.ts';
import type { MissionWar, Player, PlayerId, State } from '../sim/types.ts';
import { BANTER } from './banter.ts';
import { CAST } from './cast.ts';
import { once } from './notes.ts';
import { FOE } from './seats.ts';
import type { CharacterId, Mood, Speech } from './state.ts';
import { DAY } from './time.ts';

/** Two people get talking this long after the war began, in days: some time after the first night. */
const TIME_TO_TALK = 1.55;
/** How many seconds later the answer comes. */
const ANSWER_AFTER = 3;

/** Puts up a plain notice, which nobody says. `owner` is whose colour it has, `big` is for what must not be missed. */
export const announce = (s: State, text: string, owner: PlayerId = FOE, big = false) =>
  s.ev.push({ k: 'say', text, o: owner, big });

/** What somebody says, with their name, as it is written on the page. */
export const quote = (who: CharacterId, line: string): string =>
  `${CAST[who].name.replace('The ', '')}: “${line}”`;

/** Somebody speaks, on the map or not, with a face to match: calm, glad or cross. Nobody gets more than eight words or so. */
export const speak = (s: State, who: CharacterId, line: string, mood: Mood = 'calm') =>
  s.ev.push({ k: 'say', text: quote(who, line), who, o: seatOf(s, who), mood });

/** Where a character sits, or `NOBODY` if they are not on the map. */
const seatOf = (s: State, who: CharacterId): PlayerId => s.players.findIndex((player) => player.mind === who);

/** Somebody says this the first time it applies, and never again in this mission. `key` is as in `once`. */
export const speakOnce = (s: MissionWar, key: string, ...speech: Speech) =>
  once(s, key, () => speak(s, ...speech));

/** Two people on the map get talking, once a mission, some time after the first night. The answer comes a moment later. */
export function chat(s: MissionWar) {
  const { mission } = s;
  if (mission.reply && s.t > mission.reply.at) {
    const { line } = mission.reply;
    mission.reply = null;
    speak(s, ...line);
  }
  if (mission.chat || s.t < DAY * TIME_TO_TALK) return;
  mission.chat = 1;
  const pairs = pairsWithBanter(s.players);
  if (!pairs.length) return;
  const exchanges = BANTER[pairs[Math.floor(Sim.rnd(s) * pairs.length)]];
  const [remark, answer] = exchanges[Math.floor(Sim.rnd(s) * exchanges.length)];
  speak(s, ...remark);
  mission.reply = { at: s.t + ANSWER_AFTER, line: answer };
}

/** Every two of the characters still in the war who have something to say to each other, as keys of `BANTER`. */
function pairsWithBanter(players: Player[]): string[] {
  const here = players
    .filter((player) => player.alive && player.mind)
    .map((player) => player.mind)
    .sort();
  return here
    .flatMap((one, i) => here.slice(i + 1).map((other) => one + '+' + other))
    .filter((pair) => BANTER[pair]);
}
