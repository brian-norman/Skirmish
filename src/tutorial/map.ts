// The practice map as it is at the start.
import * as Sim from '../sim.ts';
import { RULES } from '../sim.ts';
import { lay, ME, places, RED } from './places.ts';
import type { Circle, Point, State } from '../sim/types.ts';

/** A new practice map. `colors`: one for the learner and one for the rival. */
export function build(portrait: boolean, colors: number[]): State {
  const s: State = JSON.parse(JSON.stringify(Sim.create({ players: 2, seed: 7, colors })));
  lay(portrait);
  s.w = places.w;
  s.h = places.h;
  s.river = places.river;
  s.bridges = [places.bridge];
  s.coast = []; // ground is one forest, one hill, one bridge and one lake
  s.lakes = [
    Array.from({ length: 18 }, (_, i): Point => {
      const a = (i * Math.PI) / 9;
      const r = places.lake[2] * (1 + 0.06 * Math.cos(3 * a));
      return [Math.round(places.lake[0] + Math.cos(a) * r), Math.round(places.lake[1] + Math.sin(a) * r)];
    }),
  ];
  s.woods = [
    [0, -8, 50],
    [42, 14, 34],
    [-42, 14, 34],
  ].map(([x, y, r]): Circle => [places.wood[0] + x, places.wood[1] + y, r]);
  s.hills = [[...places.hill, 78]];
  s.nextDrop = 1e9;
  s.scripted = true; // the only crate is the one in the lesson
  s.players[RED].ai = false;
  for (const o of [ME, RED]) {
    const b = s.structs.find((b) => b.k === 'base' && b.o === o)!;
    const [x, y] = o === ME ? places.me : places.foe;
    const dx = x - b.x;
    const dy = y - b.y;
    b.x = x;
    b.y = y;
    for (const w of s.walls) {
      if (w.o === o) {
        w.x1 += dx;
        w.x2 += dx;
        w.y1 += dy;
        w.y2 += dy;
      }
    }
    for (const t of s.troops) {
      if (t.o === o) {
        t.x += dx;
        t.y += dy;
        t.px = t.tx = t.x;
        t.py = t.ty = t.y;
      }
    }
    if (o === RED) b.spawn = -1e6; // Red sits still and trains nobody
  }
  const post = s.structs.find((b) => b.k === 'barracks')!; // a new war of two has one in the middle
  [post.x, post.y] = places.post;
  s.structs = s.structs.filter((b) => b.k === 'base' || b === post);
  let keep = 4;
  s.troops = s.troops.filter((t) => t.o === ME || keep-- > 0);
  // The war is a day old: that post is yours, and so are a barracks and a castle.
  post.o = ME;
  Sim.place(s, ME, 'barracks', ...places.spot);
  s.players[ME].inv.castle = 1;
  Sim.place(s, ME, 'castle', ...places.keep);
  s.day = 1;
  s.t = RULES.daySeconds + 0.01;
  s.players[ME].inv.wall += RULES.dailyWalls;
  return s;
}
