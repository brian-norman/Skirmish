// Wars that are set up by hand, for the tests that watch whole scenes: a real country made level and empty, armies put where they are wanted,
// and time run on. A single phase of a step has smaller scenes of its own, in test/unit/sim/phases/field.ts.
import * as Sim from '../../src/sim.ts';
import type {
  CreateOptions,
  Drop,
  DropKind,
  EventKind,
  GameEvent,
  PlayerId,
  Point,
  State,
  Struct,
  StructKind,
  Troop,
} from '../../src/sim.ts';

/** Seconds in one step. */
export const STEP = 1 / 30;
/** Steps in a second. */
export const SECOND = 30;
/** `State.nextDrop` for a war in which nothing comes down by itself. */
const NEVER = 1e9;
/** `Struct.spawn` of a building that is not going to train anybody. */
export const NEVER_TRAINS = -1e6;

// ---- the country -------------------------------------------------------------

/** Takes away all that could slow, hide or raise anybody. */
export function levelGround(s: State) {
  s.river = [];
  s.bridges = [];
  s.woods = [];
  s.hills = [];
  s.coast = [];
  s.lakes = [];
}

/** No building trains anybody from now on. */
export function stopTraining(s: State) {
  for (const struct of s.structs) struct.spawn = NEVER_TRAINS;
}

export function keepOnlyBases(s: State) {
  s.structs = s.structs.filter((struct) => struct.k === 'base');
}

/** A new war between computers, on level ground, in which nothing comes down. Buildings, gates and troops are as in any other. */
export function levelWar(options: CreateOptions): State {
  const s = Sim.create({ human: false, ...options });
  levelGround(s);
  s.nextDrop = NEVER;
  return s;
}

/** A level plain with nothing on it but a base for each player, and those train nobody. */
export function emptyPlain(options: CreateOptions): State {
  const s = levelWar({ shape: 'plains', climate: 'meadow', ...options });
  s.troops = [];
  s.walls = [];
  keepOnlyBases(s);
  stopTraining(s);
  return s;
}

export const middleOf = (s: State): Point => [s.w / 2, s.h / 2];

/** The first base of a player. Every war of these tests has one for whoever is asked about. */
export const baseOf = (s: State, owner: PlayerId): Struct =>
  s.structs.find((struct) => struct.k === 'base' && struct.o === owner)!;

/** A building that trains nobody. */
export const addQuietBuilding = (s: State, kind: StructKind, owner: PlayerId, [x, y]: Point): Struct =>
  Object.assign(Sim.addStruct(s, kind, owner, x, y), { spawn: NEVER_TRAINS });

/** A crate or a wagon that has just landed. */
export function addLandedDrop(s: State, kind: DropKind, [x, y]: Point, more: Partial<Drop> = {}): Drop {
  const drop: Drop = { id: s.next++, k: kind, x, y, at: 0, capBy: Sim.NOBODY, cap: 0, ...more };
  s.drops.push(drop);
  return drop;
}

// ---- armies ------------------------------------------------------------------

/** So many places in rows, from the top left one on. */
export const inRows = (count: number, [x, y]: Point, columns: number, gap = 13): Point[] =>
  Array.from({ length: count }, (_, i) => [x + (i % columns) * gap, y + Math.floor(i / columns) * gap]);

/** So many places in a disc, as close as troops stand who were sent there. */
export const inDisc = (count: number, [x, y]: Point): Point[] =>
  Array.from({ length: count }, (_, i) => {
    const angle = i * 2.39996;
    const radius = Math.sqrt(i * 58);
    return [x + Math.cos(angle) * radius, y + Math.sin(angle) * radius];
  });

/** An idle troop at each of these places. They face any way, as chance has it. */
export const addTroops = (s: State, owner: PlayerId, places: Point[]): Troop[] =>
  places.map(([x, y]) => Sim.addTroop(s, owner, x, y));

/**
 * A troop at each of these places that is like `model` in all but owner and place. Unlike `addTroops` it draws nothing by chance, so the dice of a
 * scene do not depend on how many are put there.
 */
export const addCopies = (
  s: State,
  model: Troop,
  owner: PlayerId,
  places: Point[],
  more: Partial<Troop> = {},
): Troop[] =>
  places.map(([x, y]) => {
    const troop = { ...model, id: s.next++, o: owner, x, y, px: x, py: y, tx: x, ty: y, ...more };
    s.troops.push(troop);
    return troop;
  });

export const send = (s: State, owner: PlayerId, troops: Troop[], [x, y]: Point) =>
  Sim.order(
    s,
    owner,
    troops.map((troop) => troop.id),
    x,
    y,
  );

export const troopsOf = (s: State, owner: PlayerId) => s.troops.filter((troop) => troop.o === owner);

/** The length of the way (x, y), worked out as the simulation does it. */
const lengthOf = (x: number, y: number) => Math.sqrt(x * x + y * y);

export const distance = (a: { x: number; y: number }, b: { x: number; y: number }) =>
  lengthOf(a.x - b.x, a.y - b.y);

/** How far an idle troop is from its post. */
export const strayed = (troop: Troop) => lengthOf(troop.x - troop.tx, troop.y - troop.ty);

// ---- time --------------------------------------------------------------------

/**
 * Runs a war for so many seconds, but not beyond its end, and returns all that happened. `afterStep` finds the events of that step in `State.ev`,
 * and ends the run by returning true.
 */
export function run(s: State, seconds: number, afterStep?: () => boolean | void): GameEvent[] {
  const happened: GameEvent[] = [];
  for (let i = 0; i < seconds * SECOND && s.over === null; i++) {
    s.ev.length = 0;
    Sim.step(s, STEP);
    happened.push(...s.ev);
    if (afterStep?.()) break;
  }
  return happened;
}

export const ofKind = <Kind extends EventKind>(events: GameEvent[], kind: Kind) =>
  events.filter((event): event is Extract<GameEvent, { k: Kind }> => event.k === kind);

/** A war after it was saved as text and loaded again. */
export const savedAndLoaded = <War>(war: War): War => JSON.parse(JSON.stringify(war));
