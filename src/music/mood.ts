// What the score goes by: how big the war is, how much fighting there is, and where the camera is.
import * as Campaign from '../campaign.ts';
import * as Sim from '../sim.ts';
import { SETS } from '../songs.ts';
import type { SeenWar } from '../seen.ts';
import type { PlayerId } from '../sim/types.ts';
import type { Listening, Mood } from './types.ts';

export const mood: Mood = { size: 0, heat: 0, day: 0, calm: false };
export const hourOf = (s: SeenWar) => ((s.t / Sim.RULES.daySeconds) % 1) * 24;
// Where the camera is, what is on the march there, and which set of pieces suits the war
export function lookAround(s: SeenWar, me: PlayerId | null, cam: Listening['cam'], W: number, H: number) {
  const h = hourOf(s);
  const alive = s.players.reduce((n, p) => n + +p.alive, 0);
  const p: SeenWar['players'][number] | undefined = s.players[me!]; // undefined for somebody who only watches
  mood.night = Math.max(0, Math.min(1, h < 12 ? 1 - h / 1.5 : (h - Sim.RULES.evening) / 1.5));
  mood.air = me === null ? 0.5 : 1;
  mood.set =
    p?.stand && p.alive
      ? 'stand'
      : Campaign.isMissionWar(s)
        ? Campaign.tune(s) in SETS
          ? Campaign.tune(s)
          : 'war'
        : me !== null && s.players.length > 2 && alive === 2 && p!.alive
          ? 'last'
          : 'war';
  mood.march = mood.water = mood.wood = 0;
  if (!cam || me === null) return;
  const rx = W / 2 / cam.z;
  const ry = H / 2 / cam.z;
  const zoom = Math.min(1, cam.z);
  const reach = Math.min(rx, ry);
  let feet = 0;
  for (const t of s.troops) if (t.moving && Math.abs(t.x - cam.x) < rx && Math.abs(t.y - cam.y) < ry) feet++;
  mood.march = Math.min(1, feet / 45) * zoom;
  if (s.river.length || s.lakes.length || s.coast.length) {
    mood.water =
      Math.max(
        0,
        1 -
          (Sim.deep(s, cam.x, cam.y)
            ? 0
            : Math.min(Sim.riverDist(s, cam.x, cam.y), Sim.shoreDist(s, cam.x, cam.y))) /
            (reach + 60),
      ) * zoom;
  }
  for (const [x, y, r] of s.woods) {
    mood.wood = Math.max(
      mood.wood,
      zoom * (1 - (Math.sqrt((x - cam.x) ** 2 + (y - cam.y) ** 2) - r) / (reach + 60)),
    );
  }
  mood.wood = Math.max(0, Math.min(1, mood.wood));
}
