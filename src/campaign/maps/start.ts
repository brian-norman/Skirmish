// An empty map with everyone in the mission seated, on which its `build` lays out the rest.
import * as Sim from '../../sim.ts';
import type { MissionWar } from '../../sim/types.ts';
import { CAST, hue } from '../cast.ts';
import { ME } from '../seats.ts';
import type { CharacterId, Mission, MissionId } from '../state.ts';
import type { MissionDefinition } from '../types.ts';

/** A moment that never comes. */
const NEVER = 1e9;

/**
 * An empty map of `width` by `height` for a mission, with everyone in it in their colours, `color` being the player's. No crate, crown, last stand
 * or endgame comes by itself, unless `build` changes that.
 */
export function blankMission<Id extends MissionId>(
  mission: MissionDefinition<Id>,
  width: number,
  height: number,
  color: number,
  seed: number,
  push: number,
): MissionWar<Id> {
  const cast = [mission.foe, ...(mission.pals || mission.rivals || [])];
  const s = Sim.blank({
    players: 1 + cast.length,
    w: width,
    h: height,
    seed,
    colors: [color, ...cast.map((who) => hue(who, color))],
  });
  s.scripted = true;
  s.nextDrop = NEVER;
  // The notes that this mission starts with are still missing: its `build` puts them there before anyone looks.
  s.mission = { id: mission.id, said: [] } as Mission;
  if (mission.pals) s.teams = true;
  return castPlayers(s as MissionWar<Id>, mission, cast, push); // just made so, by the same id
}

/**
 * Makes the players after the first the characters in `cast`: their names, minds and tricks, their side, and how hard the foe or the rivals
 * are. Friends are never made harder.
 */
export function castPlayers<War extends MissionWar>(
  s: War,
  mission: MissionDefinition,
  cast: CharacterId[],
  push: number,
): War {
  cast.forEach((who, i) => {
    const player = s.players[i + 1];
    const character = CAST[who];
    const isFriend = i > 0 && !!mission.pals; // the first is the foe
    const strength = isFriend ? 1 : push;
    Object.assign(player, character.trait, {
      mind: who,
      sharp: strength,
      name: character.name,
      short: character.short,
      pace: (character.trait.pace || 1) * strength,
      team: isFriend ? ME : i + 1,
    });
    if (mission.real) player.temper = character.temper;
  });
  if (mission.real) s.mission.real = true;
  return s;
}
