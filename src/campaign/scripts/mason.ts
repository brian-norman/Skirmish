// The Mason's habits as a foe: walls go up piece by piece, and other people's buildings are left empty.
import * as Sim from '../../sim.ts';
import type { MissionWar, Segment, State } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import { FOE } from '../seats.ts';
import { speakOnce } from '../speech.ts';

/** Steps between two pieces of wall: a second. */
const STEPS_PER_PIECE = 30;
/** Troops this near to a building when it is taken go home afterwards. */
const TOOK_PART = 130;
/** How far below the middle of the base they come home to. */
const BELOW_BASE = 60;

/**
 * Puts up one of these pieces of wall a second, the first that has room. It costs the foe nothing. The mission calls it while the ground is
 * theirs.
 */
export function raiseWall(s: State, pieces: Segment[]) {
  if (s.n % STEPS_PER_PIECE) return;
  const tray = s.players[FOE].inv;
  const had = tray.wall;
  for (const piece of pieces) {
    tray.wall = 1;
    if (Sim.placeWall(s, FOE, piece)) break;
  }
  tray.wall = had;
}

/** The Mason has no use for other people's buildings: takes them from you, leaves them empty and goes home. */
export function leaveTakenBuildings(s: MissionWar) {
  const { mission } = s;
  mission.own ||= s.structs.filter((struct) => struct.o === FOE).map((struct) => struct.id);
  // A copy of the list, as what is said below is added to it.
  for (const event of [...s.ev]) {
    if (event.k !== 'take' || event.o !== FOE || mission.own.includes(event.id)) continue;
    const taken = s.structs.find((struct) => struct.id === event.id);
    if (taken) {
      taken.o = Sim.NOBODY;
      taken.spawn = 0;
    }
    goHomeFrom(s, event);
    speakOnce(s, 'shoddy', 'mason', 'Shoddy work. Leave it.');
  }
}

/** Sends the foe's troops round a place home, as long as they have a base. */
function goHomeFrom(s: State, { x, y }: { x: number; y: number }) {
  const base = baseOf(s);
  if (!base) return;
  const crew = s.troops.filter((troop) => troop.o === FOE && lengthOf(troop.x - x, troop.y - y) < TOOK_PART);
  Sim.order(
    s,
    FOE,
    crew.map((troop) => troop.id),
    base.x,
    base.y + BELOW_BASE,
  );
}
