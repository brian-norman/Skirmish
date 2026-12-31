// Putting new buildings, walls and troops on the map, without asking whether they may go there.
import { cache } from './cache.ts';
import { rnd } from './chance.ts';
import { TAU } from './exact-math.ts';
import { ashore } from './ground/deep-water.ts';
import { NOBODY, RULES } from './rules.ts';
import type { PlayerId, State, Struct, StructKind, Troop, Wall } from './types.ts';

// Puts up a building, whatever is in the way
function addStruct(s: State, k: StructKind, o: PlayerId, x: number, y: number): Struct {
  const b: Struct = { id: s.next++, k, o, x, y, spawn: 0, capBy: NOBODY, cap: 0 };
  s.structs.push(b);
  return b;
}

// Puts up a piece of wall, whatever is in the way
function addWall(s: State, o: PlayerId, x1: number, y1: number, x2: number, y2: number): Wall {
  const w: Wall = { id: s.next++, o, x1, y1, x2, y2, hp: RULES.wall.hp };
  s.walls.push(w);
  cache(s).walls = null;
  return w;
}

// Puts a troop on the map, on the nearest dry ground, with that place as its post
function addTroop(s: State, o: PlayerId, x: number, y: number): Troop {
  [x, y] = ashore(s, x, y);
  const t: Troop = {
    id: s.next++,
    o,
    x,
    y,
    px: x,
    py: y,
    tx: x,
    ty: y,
    a: rnd(s) * TAU,
    moving: false,
    wp: null,
    wall: 0,
    wait: 0,
    best: 1e9,
    stuck: 0,
    run: 0,
    land: 0,
    high: 0,
    alert: 0,
    aid: null,
    raze: 0,
    dead: false,
  };
  s.troops.push(t);
  return t;
}

export { addStruct, addWall, addTroop };
