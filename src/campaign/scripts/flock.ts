// How the Magpie moves: in small bands, each after one crate or one building.
import * as Sim from '../../sim.ts';
import { ally } from '../../sim.ts';
import type { MissionWar, Point, ScriptJob, Troop, TroopId } from '../../sim/types.ts';
import { lengthOf } from '../geometry.ts';
import { baseOf } from '../holdings.ts';
import { notesOf } from '../notes.ts';
import { FOE } from '../seats.ts';
import { speakOnce } from '../speech.ts';
import { DAY } from '../time.ts';
import type { FlockOptions } from '../types.ts';

/**
 * The Magpie works in small bands. Each has one job: a crate, or a building nobody is watching. They only come when they would outnumber
 * whoever they can see there, wait in the trees first if there are any, and scatter once outnumbered. Troops hidden in a forest fool them.
 * Bands grow by the day, but it is never an army.
 */
export function flock(
  s: MissionWar,
  push: number,
  {
    o = FOE,
    from = 0,
    most = 1,
    keep = 6,
    bold = false,
    cap = 11 + s.day * 4,
    edge = 1.5,
  }: FlockOptions = {},
) {
  const nest = baseOf(s, o);
  const M = notesOf(s, o);
  if (!nest || s.n % Math.round(45 / push / push)) return;
  M.jobs ||= [];
  const all = new Map(s.troops.filter((t) => t.o === o).map((t) => [t.id, t]));
  const seen = s.troops.filter((t) => !ally(s, t.o, o) && !Sim.hidden(s, t, o));
  const foes = (x: number, y: number, r = 150) =>
    seen.reduce((n, t) => n + +(lengthOf(t.x - x, t.y - y) < r), 0);
  const coming = (x: number, y: number) =>
    seen.reduce((n, t) => n + +(lengthOf(t.x - x, t.y - y) < 150 || lengthOf(t.tx - x, t.ty - y) < 70), 0);
  const fly = (ids: TroopId[]) => Sim.order(s, o, ids, nest.x + 50, nest.y + 50);
  M.jobs = M.jobs.filter((j) => {
    j.ids = j.ids.filter((i) => all.has(i));
    if (!j.ids.length) return false;
    const band = j.ids.map((i) => all.get(i)!);
    const x = band.reduce((n, t) => n + t.x, 0) / band.length;
    const y = band.reduce((n, t) => n + t.y, 0) / band.length;
    const done =
      j.k === 'crate'
        ? !s.drops.some((d) => d.id === j.id)
        : !s.structs.some((b) => b.id === j.id && !ally(s, b.o, o)) &&
          !foes(j.x, j.y, 400) &&
          s.t > j.at + 40;
    const scared =
      foes(x, y) > band.filter((t) => lengthOf(t.x - x, t.y - y) < 150).length * 1.25 + 1 ||
      foes(j.x, j.y) > band.length * 1.25 + 1;
    if (done || scared) {
      fly(j.ids);
      if (scared) {
        if (s.players[o].mind === 'magpie') speakOnce(s, 'fled', 'magpie', 'I was just leaving.');
      }
      return false;
    }
    if (j.via && lengthOf(x - j.via[0], y - j.via[1]) < 60) {
      j.via = null;
      Sim.order(s, o, j.ids, j.x, j.y);
    }
    return true;
  });
  const busy = new Set(M.jobs.flatMap((j) => j.ids));
  const far = (t: Pick<Troop, 'x' | 'y'>, b: Pick<Troop, 'x' | 'y'>) => lengthOf(t.x - b.x, t.y - b.y);
  const idle = [...all.values()]
    .filter((t) => !t.moving && !busy.has(t.id) && !s.drops.some((d) => d.own === o && far(t, d) < 100))
    .sort((a, b) => far(a, nest) - far(b, nest) || a.id - b.id)
    .slice(Math.round(keep * push));
  const send = (k: ScriptJob['k'], id: ScriptJob['id'], x: number, y: number, n: number, via?: Point) => {
    if (idle.length < n || n > Math.round(cap * push)) return false;
    idle.sort((a, b) => far(a, { x, y }) - far(b, { x, y }) || a.id - b.id);
    const ids = idle.splice(0, n).map((t) => t.id);
    M.jobs!.push({ k, id, x, y, ids, via, at: s.t });
    Sim.order(s, o, ids, ...(via || [x, y]));
    return true;
  };
  // On easy they only set out for a crate once it has landed
  for (const d of s.drops) {
    if (
      !(d.own! >= 0) && // in nobody's hoard, and undefined is not either
      (push >= 1 || s.t >= d.at) &&
      !M.jobs.some((j) => j.id === d.id) &&
      !s.troops.some((t) => t.o !== o && ally(s, t.o, o) && lengthOf(t.tx - d.x, t.ty - d.y) < 60)
    ) {
      send('crate', d.id, d.x, d.y, Math.max(5, Math.ceil(coming(d.x, d.y) * 1.4) + 1));
    }
  }
  if (s.t < from * DAY) return;
  const den = s.structs.filter((b) => b.k === 'base' && b.o >= 0 && !ally(s, b.o, o));
  const easy = s.structs
    .filter(
      (b) =>
        b.o >= 0 &&
        !ally(s, b.o, o) &&
        (b.k === 'base' ? bold : !den.some((q) => lengthOf(q.x - b.x, q.y - b.y) < 230)) &&
        !M.jobs!.some((j) => j.id === b.id),
    )
    .map((b) => ({ b, n: coming(b.x, b.y) }))
    .sort((a, b) => a.n - b.n || far(a.b, nest) - far(b.b, nest));
  for (const { b, n } of easy) {
    if (M.jobs.filter((j) => j.k === 'post').length < most) {
      const wood = s.woods
        .filter((w) => w[2] > 40 && lengthOf(w[0] - b.x, w[1] - b.y) < 260)
        .sort((u, v) => lengthOf(u[0] - b.x, u[1] - b.y) - lengthOf(v[0] - b.x, v[1] - b.y))[0];
      send('post', b.id, b.x, b.y, Math.max(6, Math.ceil(n * edge) + 2), wood && [wood[0], wood[1]]);
    }
  }
}
