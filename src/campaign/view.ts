// What the drawing, the music and the panel at the top ask about a mission under way.
import type { Drop, MissionWar, Struct } from '../sim/types.ts';
import { HILLTOP } from './maps/hilltop.ts';
import { FOE } from './seats.ts';
import type { CharacterId } from './state.ts';
import { of } from './story.ts';
import type { Costume, Goal, Mark, Site } from './types.ts';

/** Whose set of music plays, a key of `SETS` in songs.ts. */
export const tune = (s: MissionWar): CharacterId =>
  s.mission.tune || of(s).tune || (s.players[FOE].mind as CharacterId); // in a mission everybody but the player is a character

/** How the mission is going, for the panel at the top. */
export const goal = (s: MissionWar): Goal => of(s).goal(s);

/** What a building or a crate looks like in this mission, if not like itself. */
export const look = (s: MissionWar, wearer: Struct | Drop): Costume | false | undefined =>
  of(s).look?.(s, wearer);

/** The tower that is going up, unless it stands already. */
export const site = (s: MissionWar): Site | false | undefined => !isTowerUp(s) && of(s).site?.(s);

/** Whether the building on the hilltop wears a costume already. */
const isTowerUp = (s: MissionWar): boolean =>
  s.structs.some((struct) => struct.x === HILLTOP[0] && struct.y === HILLTOP[1] && of(s).look?.(s, struct));

/** What to point out on the map now. */
export const marks = (s: MissionWar): Mark[] => of(s).marks(s);
