// People's names on the map, online.
import type { Seen } from '../../seen.ts';
import { RULES } from '../../sim.ts';
import type { Player, PlayerId, TroopId } from '../../sim/types.ts';
import { LINES } from '../palette.ts';
import { drawLabel } from '../pieces/label.ts';
import type { Stage } from '../stage.ts';
import type { ShownTroop } from '../types.ts';

/** A screen up to this many pixels wide is a phone's, where names always have this size. */
const PHONE_WIDTH = 640;
const NAME_ON_PHONE = 0.66;
/** On others they have their full size from this zoom on, and are never smaller than this. */
const FULL_NAME_FROM_ZOOM = 0.7;
const SMALLEST_NAME = 0.72;

/** How far below a base the name begins, and how far above a troop, in map units. */
const BELOW_BASE = 8;
const ABOVE_TROOP = 12;
/** From there to the middle of a name of full size, in pixels. */
const TO_MIDDLE = 16;

/** Troops this near to each other, both across and down, are together, in map units. */
const TOGETHER = 60;
/** About how many of a player's troops are looked at to find one with many round it. */
const MOST_LOOKED_AT = 24;

/**
 * Online, people's names in their colours: on their bases, or on their troops when no base of theirs is in sight. Computers have none. `sides`: the
 * troops that `drawTroops` drew, by player.
 */
export function drawNames(stage: Stage, sides: ShownTroop[][]) {
  const { s, view } = stage;
  if (!view.names) return;
  for (const player of s.players) {
    const name = view.names[player.id];
    if (name && player.id !== view.me && player.alive) drawNameOf(stage, player, name, sides[player.id]);
  }
}

/** The name of one player, on each base of theirs in sight, or on one of these troops of theirs. */
function drawNameOf(stage: Stage, player: Seen<Player>, name: string, troops: ShownTroop[]) {
  const { s, view, isOnScreen, screenX, screenY } = stage;
  const scale =
    view.W <= PHONE_WIDTH
      ? NAME_ON_PHONE
      : Math.max(SMALLEST_NAME, Math.min(1, view.cam.z / FULL_NAME_FROM_ZOOM));
  const homes = s.structs.filter(
    (struct) => struct.k === 'base' && struct.o === player.id && isOnScreen(struct.x, struct.y, 0),
  );
  for (const home of homes) {
    const y = screenY(home.y + RULES.base.r + BELOW_BASE) + TO_MIDDLE * scale;
    drawName(stage, player, name, screenX(home.x), y, scale);
  }
  if (homes.length) return;
  const bearer = nameBearerOf(
    player.id,
    troops.filter(({ x, y }) => isOnScreen(x, y, 0)),
  );
  if (!bearer) return;
  const y = screenY(bearer.y - ABOVE_TROOP) - TO_MIDDLE * scale;
  drawName(stage, player, name, screenX(bearer.x), y, scale);
}

/** A name in the colour of its player, in the middle of this place on the screen. */
function drawName({ g }: Stage, player: Seen<Player>, name: string, x: number, y: number, scale: number) {
  const colour = LINES[player.color];
  g.save();
  g.translate(x, y);
  g.scale(scale, scale);
  drawLabel(g, name, 0, 0, colour.c, colour.on, 0);
  g.restore();
}

/** Which of a rival's troops carries their name. */
export const nameBearers = new Map<PlayerId, TroopId>();

/**
 * That troop, out of those in sight: one with many others round it, and the same one for as long as it is in sight, so that the name does not jump
 * about.
 */
export function nameBearerOf(owner: PlayerId, troops: ShownTroop[]): ShownTroop | null {
  const bearer = troops.find(({ troop }) => troop.id === nameBearers.get(owner));
  if (bearer) return bearer;
  const best = mostCrowded(troops);
  if (best) nameBearers.set(owner, best.troop.id);
  else nameBearers.delete(owner);
  return best;
}

/** The one with the most others round it, out of a sample spread over the list. Null when the list is empty. */
function mostCrowded(troops: ShownTroop[]): ShownTroop | null {
  const step = Math.ceil(troops.length / MOST_LOOKED_AT);
  let best: ShownTroop | null = null;
  let mostNear = -1;
  for (let i = 0; i < troops.length; i += step) {
    const candidate = troops[i];
    let near = 0;
    for (const { x, y } of troops) {
      if (Math.abs(candidate.x - x) < TOGETHER && Math.abs(candidate.y - y) < TOGETHER) near++;
    }
    if (near <= mostNear) continue;
    mostNear = near;
    best = candidate;
  }
  return best;
}
