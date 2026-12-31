// An empty map with everyone in the mission seated, on which its `build` lays out the rest.
import * as Sim from '../../sim.ts';
import type { MissionWar } from '../../sim/types.ts';
import { CAST, hue } from '../cast.ts';
import { ME } from '../seats.ts';
import type { CharacterId, Mission, MissionId } from '../state.ts';
import type { MissionDefinition } from '../types.ts';

/**
 * An empty map of `w` by `h` for a mission, with everyone in it in their colours. No crate, crown, last stand or endgame comes by itself,
 * unless `build` changes that.
 */
export function blankMission<Id extends MissionId>(
  M: MissionDefinition<Id>,
  w: number,
  h: number,
  color: number,
  seed: number,
  push: number,
): MissionWar<Id> {
  const cast = [M.foe, ...(M.pals || M.rivals || [])];
  const s = Sim.blank({
    players: 1 + cast.length,
    w,
    h,
    seed,
    colors: [color, ...cast.map((c) => hue(c, color))],
  });
  s.scripted = true;
  s.nextDrop = 1e9;
  // The notes that this mission starts with are still missing: its `build` puts them there before anyone looks.
  s.mission = { id: M.id, said: [] } as Mission;
  if (M.pals) s.teams = true;
  return castPlayers(s as MissionWar<Id>, M, cast, push); // just made so, by the same id
}

/**
 * Makes the players after the first the characters in `cast`: their names, minds and tricks, their side, and how hard the foe or the rivals
 * are. Friends are never made harder.
 */
export function castPlayers<War extends MissionWar>(
  s: War,
  M: MissionDefinition,
  cast: CharacterId[],
  push: number,
): War {
  cast.forEach((c, i) => {
    const p = s.players[i + 1];
    const C = CAST[c];
    Object.assign(p, C.trait, {
      mind: c,
      sharp: i && M.pals ? 1 : push,
      name: C.name,
      short: C.short,
      pace: (C.trait.pace || 1) * (i && M.pals ? 1 : push),
      team: i && M.pals ? ME : i + 1,
    });
    if (M.real) p.temper = C.temper;
  });
  if (M.real) s.mission.real = true;
  return s;
}
