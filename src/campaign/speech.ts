// What is said on the map: notices, what the characters say by the script, and their talk among themselves.
import * as Sim from '../sim.ts';
import type { MissionWar, PlayerId, State } from '../sim/types.ts';
import { BANTER } from './banter.ts';
import { CAST } from './cast.ts';
import { once } from './notes.ts';
import { FOE } from './seats.ts';
import type { CharacterId, Mood, Speech } from './state.ts';
import { DAY } from './time.ts';

/** Puts up a plain notice, which nobody says. `o` is whose colour it has, `big` is for what must not be missed. */
export const announce = (s: State, text: string, o: PlayerId = FOE, big = false) =>
  s.ev.push({ k: 'say', text, o, big });

/** What somebody says, with their name, as it is written on the page. */
export const quote = (who: CharacterId, line: string): string =>
  `${CAST[who].name.replace('The ', '')}: “${line}”`;

/** Somebody speaks, on the map or not, with a face to match: calm, glad or cross. Nobody gets more than eight words or so. */
export const speak = (s: State, who: CharacterId, line: string, mood: Mood = 'calm') =>
  s.ev.push({ k: 'say', text: quote(who, line), who, o: s.players.findIndex((p) => p.mind === who), mood });

/** Somebody says this the first time it applies, and never again in this mission. `key` is as in `once`. */
export const speakOnce = (s: MissionWar, key: string, ...a: Speech) => once(s, key, () => speak(s, ...a));

/** Two people on the map get talking, once a mission, some time after the first night. The answer comes a moment later. */
export function chat(s: MissionWar) {
  const M = s.mission;
  if (M.reply && s.t > M.reply.at) {
    const [w, l, m] = M.reply.line;
    M.reply = null;
    speak(s, w, l, m);
  }
  if (M.chat || s.t < DAY * 1.55) return;
  M.chat = 1;
  const here = s.players
    .filter((p) => p.alive && p.mind)
    .map((p) => p.mind)
    .sort();
  const all = here.flatMap((a, i) => here.slice(i + 1).map((b) => a + '+' + b)).filter((k) => BANTER[k]);
  if (!all.length) return;
  const list = BANTER[all[Math.floor(Sim.rnd(s) * all.length)]];
  const [a, b] = list[Math.floor(Sim.rnd(s) * list.length)];
  speak(s, ...a);
  M.reply = { at: s.t + 3, line: b };
}
