// Putting new buildings, walls and troops on the map, without asking whether they may go there.
import { cacheOf } from './cache.ts';
import { rnd } from './chance.ts';
import { TAU } from './exact-math.ts';
import { ashore } from './ground/deep-water.ts';
import { NOBODY, RULES } from './rules.ts';
import type { PlayerId, State, Struct, StructKind, Troop, Wall } from './types.ts';

/** `Troop.best` at the start of a stretch: further than any way, so that the first look at it finds it nearer. */
export const FURTHEST = 1e9;

/** Puts up a building, whatever is in the way. */
export function addStruct(s: State, kind: StructKind, owner: PlayerId, x: number, y: number): Struct {
  const struct: Struct = { id: s.next++, k: kind, o: owner, x, y, spawn: 0, capBy: NOBODY, cap: 0 };
  s.structs.push(struct);
  return struct;
}

/** Puts up a piece of wall, whatever is in the way. */
export function addWall(s: State, owner: PlayerId, x1: number, y1: number, x2: number, y2: number): Wall {
  const wall: Wall = { id: s.next++, o: owner, x1, y1, x2, y2, hp: RULES.wall.hp };
  s.walls.push(wall);
  cacheOf(s).walls = null;
  return wall;
}

/** Puts a troop on the map, on the nearest dry ground, with that place as its post. */
export function addTroop(s: State, owner: PlayerId, x: number, y: number): Troop {
  const [dryX, dryY] = ashore(s, x, y);
  const troop: Troop = {
    id: s.next++,
    o: owner,
    x: dryX,
    y: dryY,
    px: dryX,
    py: dryY,
    tx: dryX,
    ty: dryY,
    a: rnd(s) * TAU,
    moving: false,
    wp: null,
    wall: 0,
    wait: 0,
    best: FURTHEST,
    stuck: 0,
    run: 0,
    land: 0,
    high: 0,
    alert: 0,
    aid: null,
    raze: 0,
    dead: false,
  };
  s.troops.push(troop);
  return troop;
}
