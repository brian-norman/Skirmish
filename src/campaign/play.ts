// Playing a mission: setting it up, and each step of it.
import type { MissionWar, State } from '../sim/types.ts';
import { GIFTS } from './cast.ts';
import { PUSH_PER_FORM } from './difficulty.ts';
import { endMission } from './ending.ts';
import { once } from './notes.ts';
import { leaveTakenBuildings } from './scripts/mason.ts';
import { ME, FIRST_PAL } from './seats.ts';
import { chat } from './speech.ts';
import { find, index, of } from './story.ts';
import type { BuildOptions } from './types.ts';

/** A mission ready to play, with all that friends have taught the player by then. */
export function build(
  id: string,
  {
    color = 0,
    seed = 1,
    done = {},
    form = 0,
    push = find(id)!.push * (1 + form * PUSH_PER_FORM),
  }: BuildOptions = {},
): MissionWar {
  const s = find(id)!.build(color, seed, push);
  s.mission.push = push;
  for (const teacher in GIFTS) {
    if (done[teacher] && index(teacher) < index(id)) Object.assign(s.players[ME], GIFTS[teacher]);
  }
  return s;
}

/**
 * Goes on with the script by `dt` seconds. It comes after the steps of the computer players and of the simulation. Only for a war with a `mission`:
 * whoever calls it has looked, but TypeScript does not take a `State` for a `MissionWar` because of that, so it is not asked for here.
 */
export function step(s: State, dt: number): void;
export function step<War extends MissionWar>(s: War, dt: number): void {
  if (s.over !== null) return;
  const mission = of(s);
  if (!s.players[ME].alive) {
    endMission(s, !!s.mission.turned); // friends do not fight on without you, but a bridge once taken is won
    return;
  }
  if (mission.pals && s.players[FIRST_PAL].team === ME) {
    once(s, 'join', () => s.ev.push({ k: 'join', o: FIRST_PAL }));
  }
  chat(s);
  if (mission.foe === 'mason' && !s.mission.turned) leaveTakenBuildings(s);
  mission.step(s, dt, s.mission.push || 1); // a mission saved before it had its own push
}
