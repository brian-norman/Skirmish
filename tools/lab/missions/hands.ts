// What the bots that play missions can see and do. They are player 0, and the foe is player 1.
import * as Sim from '../../../src/sim.ts';
import type { Piece, PlayerId, Point, State, Struct, Troop } from '../../../src/sim/types.ts';

export const ME: PlayerId = 0;
export const FOE: PlayerId = 1;

/** How a bot plays: `idle` touches nothing, `plain` throws everyone at the goal, `keen` thinks. */
export type Skill = 'idle' | 'plain' | 'keen';

/** What a bot knows when it gives orders. */
export interface Situation {
  s: State;
  isKeen: boolean;
  /** Its troops that stand still. Whoever sends some of them takes them out. */
  free: Troop[];
  base: Struct;
  /** The grey building nearest to its base. */
  post: Struct | undefined;
}

/** How far something is from a place. */
export const away = (thing: { x: number; y: number }, [x, y]: Point) => Math.hypot(thing.x - x, thing.y - y);
/** How far the place it was sent to is from another. */
export const headedAway = (troop: Troop, [x, y]: Point) => Math.hypot(troop.tx - x, troop.ty - y);
/** Where something is, as orders want it. */
export const placeOf = ({ x, y }: { x: number; y: number }): Point => [x, y];
/** Compares by how far things are from a place. */
export const byDistance = (place: Point) => (a: { x: number; y: number }, b: { x: number; y: number }) =>
  away(a, place) - away(b, place);

/** The troops of the player. */
export const ours = (s: State) => s.troops.filter((troop) => troop.o === ME);
/** Somebody's troops within a radius. */
export const troopsNear = (s: State, owner: PlayerId, place: Point, radius: number) =>
  s.troops.filter((troop) => troop.o === owner && away(troop, place) < radius);
/** The middle of some troops, or the corner of the map for none. */
export const middleOf = (troops: Troop[]): Point => [
  troops.reduce((sum, troop) => sum + troop.x, 0) / (troops.length || 1),
  troops.reduce((sum, troop) => sum + troop.y, 0) / (troops.length || 1),
];

/** Is this troop taking a building? */
export const isTaking = (s: State) => (troop: Troop) =>
  s.structs.some((struct) => struct.capBy === ME && away(struct, placeOf(troop)) < 90);
/** Is this troop free to go, as far as takeovers are concerned? */
export const isNotTaking = (s: State) => (troop: Troop) => !isTaking(s)(troop);
/** Does our side have the building at this place? */
export const isHeld = (s: State) => (place: Point) =>
  s.structs.some((struct) => struct.x === place[0] && struct.y === place[1] && Sim.ally(s, struct.o, ME));

/** Sends troops somewhere, if there are any. */
export function send(s: State, troops: Troop[], [x, y]: Point) {
  if (troops.length) {
    Sim.order(
      s,
      ME,
      troops.map((troop) => troop.id),
      x,
      y,
    );
  }
}
/** Takes the nearest so many out of a list and sends them. */
export const sendNearest = (s: State, free: Troop[], place: Point, count: number) =>
  send(s, free.sort(byDistance(place)).splice(0, count), place);

/** Calls an airstrike, if there is one. */
export const strike = (s: State, [x, y]: Point) => Sim.place(s, ME, 'strike', x, y);
/** Builds as near to a place as it can, if there is such a piece in the tray. */
export function build(s: State, piece: Piece, [x, y]: Point) {
  for (let radius = 0; radius < 260; radius += 14) {
    for (let angle = 0; angle < 6.3; angle += 0.5) {
      const has = s.players[ME].inv[piece] > 0;
      if (has && Sim.place(s, ME, piece, x + Math.cos(angle) * radius, y + Math.sin(angle) * radius)) return;
    }
  }
}

/** Sends a few to a grey building, unless somebody is there or on the way. Says whether nobody was. */
export function claim(s: State, free: Troop[], post: Struct | undefined) {
  if (!post) return false;
  const place = placeOf(post);
  if (troopsNear(s, ME, place, 90).length) return false;
  if (ours(s).some((troop) => headedAway(troop, place) < 60)) return false;
  sendNearest(s, free, place, 5);
  return true;
}

/** Of these troops, those who can go: everyone but the first `guards` at each place. */
export const beyondGuards = (s: State, troops: Troop[], places: Point[], guards: number) =>
  troops.filter(
    (troop) =>
      !places.some(
        (place) => away(troop, place) < 80 && troopsNear(s, ME, place, 80).indexOf(troop) < guards,
      ),
  );

/** Marches on a place once enough are free: keen waits for the odds, plain only for a crowd of `least`. */
export function storm({ s, isKeen }: Situation, crew: Troop[], place: Point, least: number) {
  const foes = troopsNear(s, FOE, place, 150).length;
  const there = crew.filter((troop) => away(troop, place) < 60);
  if (there.length > 5 && !foes) return;
  if (crew.length < (isKeen ? Math.max(least, foes * 1.5 + 6) : least)) return;
  if (s.players[ME].inv.strike && foes > 4) strike(s, place);
  send(
    s,
    crew.filter((troop) => !there.includes(troop)),
    place,
  );
}
