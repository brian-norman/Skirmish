// The practice map as it is at the start.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import type { Circle, Outline, PlayerId, Point, State, Struct } from '../sim/types.ts';
import { lay, ME, places, RED } from './places.ts';

/** Any will do, as long as it is always the same. */
const SEED = 7;
const HILL_RADIUS = 78;
/** How many corners the shore of the lake has. */
const LAKE_CORNERS = 18;
/** How many troops the rival has at home. */
const RIVALS_AT_HOME = 4;
/** No crate comes by itself, */
const OUT_OF_REACH = 1e9;
/** and a building with its next troop this far off never trains one. */
export const NEVER_TRAINS = -1e6;

/** A new practice map. `colors`: one for the learner and one for the rival. */
export function build(portrait: boolean, colors: number[]): State {
  const s: State = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: SEED, colors })));
  lay(portrait);
  layGround(s);
  s.nextDrop = OUT_OF_REACH;
  s.scripted = true; // the only crate is the one in the lesson
  s.players[RED].ai = false;
  moveHome(s, ME, places.me);
  // Red sits still and trains nobody.
  moveHome(s, RED, places.foe).spawn = NEVER_TRAINS;

  const post = s.structs.find((struct) => struct.k === 'barracks')!; // a new war of two has one in the middle
  [post.x, post.y] = places.post;
  s.structs = s.structs.filter((struct) => struct.k === 'base' || struct === post);
  const rivals = s.troops.filter((troop) => troop.o === RED);
  const staying = new Set(rivals.slice(0, RIVALS_AT_HOME));
  s.troops = s.troops.filter((troop) => troop.o === ME || staying.has(troop));

  // The war is a day old: that post is yours, and so are a barracks and a castle.
  const { inv } = s.players[ME];
  post.o = ME;
  Sim.place(s, ME, 'barracks', ...places.spot);
  inv.castle = 1;
  Sim.place(s, ME, 'castle', ...places.keep);
  s.day = 1;
  s.t = RULES.daySeconds + 0.01;
  inv.wall += RULES.dailyWalls;
  return s;
}

/** The ground is one river with a bridge, one forest, one hill and one lake. */
function layGround(s: State) {
  s.w = places.w;
  s.h = places.h;
  s.river = places.river;
  s.bridges = [places.bridge];
  s.coast = [];
  s.lakes = [shoreOf(places.lake)];
  s.woods = [
    [0, -8, 50],
    [42, 14, 34],
    [-42, 14, 34],
  ].map(([dx, dy, radius]): Circle => [places.wood[0] + dx, places.wood[1] + dy, radius]);
  s.hills = [[...places.hill, HILL_RADIUS]];
}

/** The shore of the lake, which wavers a little about its circle. */
const shoreOf = ([x, y, radius]: Circle): Outline =>
  Array.from({ length: LAKE_CORNERS }, (_, i): Point => {
    const angle = (i * Math.PI) / (LAKE_CORNERS / 2);
    const away = radius * (1 + 0.06 * Math.cos(3 * angle));
    return [Math.round(x + Math.cos(angle) * away), Math.round(y + Math.sin(angle) * away)];
  });

/** Moves a base, with its walls and troops, to another place. Returns the base. */
function moveHome(s: State, owner: PlayerId, [x, y]: Point): Struct {
  const base = s.structs.find((struct) => struct.k === 'base' && struct.o === owner)!; // everyone starts with one
  const dx = x - base.x;
  const dy = y - base.y;
  base.x = x;
  base.y = y;
  for (const wall of s.walls) {
    if (wall.o !== owner) continue;
    wall.x1 += dx;
    wall.x2 += dx;
    wall.y1 += dy;
    wall.y2 += dy;
  }
  for (const troop of s.troops) {
    if (troop.o !== owner) continue;
    troop.x += dx;
    troop.y += dy;
    troop.px = troop.x;
    troop.py = troop.y;
    troop.tx = troop.x;
    troop.ty = troop.y;
  }
  return base;
}
