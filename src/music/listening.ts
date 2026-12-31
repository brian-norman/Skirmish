// Listening to the war: which of its events are heard, and how loud.
import * as Sim from '../sim.ts';
import type { SeenWar } from '../seen.ts';
import type { DropId, PlayerId, StructId } from '../sim/types.ts';
import { hourOf, mood, lookAround } from './mood.ts';
import { playSound, orchestra } from './player.ts';
import type { Ear, Listening, MakeNoise, NoiseName, NoiseNotes, Noises } from './types.ts';

/** Where something was heard on the map. */
type Spot = { x: number; y: number };

// Reads the state and its events, never changes them. `ear` remembers what was true a moment ago.
let ear: Ear | null = null;
const SECONDS_BETWEEN: Partial<Record<NoiseName, number>> = {
  clash: 0.07,
  fallen: 0.09,
  chip: 0.06,
  creak: 1.1,
  crumble: 0.12,
  recruit: 0.45,
  turn: 0.05,
  raised: 0.4,
  alarm: 5,
  boom: 0.08,
  falling: 0.1,
}; // seconds before the same noise again
const newEar = (s: SeenWar): Ear => ({
  s,
  last: {},
  dial: new Map(),
  landed: new Set(s.drops.filter((d) => s.t >= d.at).map((d) => d.id)),
  hour: hourOf(s),
  band: !!s.mission?.band?.length,
  next: 0,
  near: {},
});
/** Hears one frame of the war, as `me` or, with null, as somebody who only watches. Takes in the events of `s.ev`, so call it once for each. */
export function feed(
  s: SeenWar,
  me: PlayerId | null,
  { calm = false, dt = 0.016, cam = null, W = 1000, H = 700, speed = 1 }: Listening = {},
): void {
  if (ear?.s !== s) {
    ear = newEar(s);
    mood.pulse = 0;
  }
  // From here on there is an ear, and it has a clock
  ear!.now = (ear!.now || 0) + dt;
  const place = (x: number | undefined, y: number | undefined) => {
    if (!cam || x === undefined) return { pan: 0, v: 1, far: 0 }; // quieter the further off screen, or the higher up you are
    const px = ((x - cam.x) * cam.z) / (W / 2);
    const py = ((y! - cam.y) * cam.z) / (H / 2);
    const far = Math.max(0, Math.abs(px) - 1, Math.abs(py) - 1);
    return { pan: px * 0.75, v: (0.45 + 0.55 * Math.min(1, cam.z)) / (1 + far * 2.2), far };
  };
  const ready = (name: NoiseName) => ear!.now! - (ear!.last[name] ?? -9) >= (SECONDS_BETWEEN[name] || 0);
  const noise: MakeNoise = (name, x, y, more: NoiseNotes<Noises[typeof name]> = {}) => {
    const at = { ...place(x, y), ...more };
    at.v *= more.loud || 1;
    if (at.v < 0.14 || !ready(name)) return;
    ear!.last[name] = ear!.now;
    playSound('fx', name, at);
  };
  const war = me !== null;
  const own = (o: PlayerId) => war && o === me;
  const near = (a: Spot, b: Spot) => place(b.x, b.y).v - place(a.x, a.y).v;
  let duels = 0;
  let mine = 0;
  const fights: Spot[] = [];
  const fallen: Spot[] = [];
  const hits: Spot[] = [];
  for (const e of s.ev) {
    if (e.k === 'duel') {
      const us = !war || e.a[0] === me || e.b[0] === me;
      duels += us ? 1 : 0.25;
      if (war && us) mine++;
      fights.push(e);
      continue;
    }
    if (!orchestra.engine || !war) continue;
    if (e.k === 'die') fallen.push(e);
    else if (e.k === 'hit') hits.push(e);
    else if (e.k === 'break') noise('crumble', e.x, e.y);
    else if (e.k === 'spawn') {
      const b = s.structs.find((b) => b.id === e.id);
      if (b && own(b.o)) noise('recruit', b.x, b.y, { k: b.id });
    } else if (e.k === 'turn') noise('turn', e.x, e.y);
    else if (e.k === 'aim') {
      noise('falling', e.x, e.y, { k: Sim.RULES.strike.delay / (speed || 1), loud: 1.2 });
    } else if (e.k === 'boom') {
      noise('boom', e.x, e.y);
      playSound('accent', 'boom');
    } else if (e.k === 'final') playSound('accent', 'final');
    else if (e.k === 'spent') playSound('accent', 'spent');
    else if (e.k === 'haul') {
      noise('creak', e.x, e.y, { loud: 1.3 });
      if (own(e.o)) playSound('accent', 'send', 20);
      else if (own(e.was)) playSound('accent', 'robbed', '');
    } else if (e.k === 'drop' && e.kind === 'siege') playSound('accent', 'call');
    else if (e.k === 'open' && e.kind === 'siege') {
      noise('crack', e.x, e.y);
      if (Sim.ally(s, e.o, me)) playSound('accent', 'open', 'siege');
      else playSound('accent', 'besieged');
    } else if (e.k === 'drop') {
      playSound('accent', 'drop');
      noise('chute', e.x, e.y, { loud: 1.3 });
    } else if (e.k === 'open') {
      noise('crack', e.x, e.y);
      playSound('accent', own(e.o) ? 'open' : 'robbed', own(e.o) ? e.kind : own(e.from) ? 'turncoat' : '');
    } else if (e.k === 'crown') {
      if (own(e.o)) playSound('accent', 'crown');
      else if (own(e.was)) playSound('accent', 'uncrown');
      else if (e.o >= 0) playSound('accent', 'rival');
    } else if (e.k === 'stand') {
      if (own(e.o) && s.players[me!].alive) playSound('accent', e.on ? 'stand' : 'held');
    } else if (e.k === 'build') {
      own(e.o)
        ? playSound('accent', 'build', s.structs.find((b) => b.x === e.x && b.y === e.y)?.k)
        : noise('raised', e.x, e.y, { k: s.structs.find((b) => b.x === e.x && b.y === e.y)?.k });
    } else if (e.k === 'mend') playSound('accent', 'mend', e.n);
    else if (e.k === 'say') {
      if (e.who) playSound('accent', 'say', e.who);
    } else if (e.k === 'join') playSound('accent', 'held');
    else if (e.k === 'betray') playSound('accent', 'robbed', 'turncoat');
    else if (e.k === 'out') playSound('accent', 'out');
    else if (e.k === 'take') {
      if (e.b === 'base') playSound('accent', 'base');
      if (own(e.o)) playSound('accent', 'rise', e.b);
      else if (own(e.was)) playSound('accent', 'fall');
      if (e.prize && own(e.o)) playSound('accent', 'prize');
    }
  }
  // A melee is a few clashes from its nearest corners, spread over the half second between rolls
  if (orchestra.engine && war) {
    for (const [list, name, most] of [
      [fights, 'clash', 4],
      [fallen, 'fallen', 2],
      [hits, 'chip', 3],
    ] as const) {
      if (list.length && ready(name)) {
        list.sort(near);
        const loud = Math.min(1.5, 0.75 + list.length * 0.05);
        for (let i = 0; i < Math.min(most, list.length); i++) {
          const e = list[i];
          const at = place(e.x, e.y);
          if (i) ear!.last[name] = -9;
          if (at.v > 0.2) noise(name, e.x, e.y, { loud, late: i * 0.09 + Math.random() * 0.06 });
        }
      }
    }
  }
  if (mine) for (let i = 0; i < Math.min(3, mine); i++) playSound('touch', 'dice', orchestra.step + i);
  if (orchestra.engine && war && !calm) hearChanges(s, me, noise);
  if (ear!.now! >= ear!.next) {
    ear!.next = ear!.now! + 0.25;
    lookAround(s, me, cam, W, H);
  }
  const raid = war && s.structs.some((b) => b.o === me && b.capBy >= 0) ? 0.45 : 0;
  mood.pulse = Math.min(1, (mood.pulse || 0) * Math.exp(-dt / 2.4) + duels * 0.09);
  const want = Math.max(raid, mood.pulse);
  mood.heat += (want - mood.heat) * Math.min(1, dt * (want > mood.heat ? 2 : 0.5));
  mood.size = Math.min(1, s.troops.length / 260);
  mood.day = s.day;
  mood.calm = calm;
}
// Things that have no event of their own: dials filling, crates touching down, the time of day, a rival on the move
function hearChanges(s: SeenWar, me: PlayerId, noise: MakeNoise) {
  const dial = (
    id: StructId | DropId,
    who: PlayerId,
    cap: number,
    parts: number,
    x: number,
    y: number,
    name: 'gaining' | 'prying',
  ) => {
    const was = ear!.dial.get(id);
    const k = who === me ? Math.floor(cap * parts) : -1;
    if (k !== was) {
      ear!.dial.set(id, k);
      if (k > 0 && k > (was ?? k)) noise(name, x, y, { k });
    }
  };
  for (const b of s.structs) {
    if (b.o === me && b.capBy >= 0) noise('alarm', b.x, b.y, { v: 1, far: 0 });
    dial(b.id, b.capBy, b.cap, 6, b.x, b.y, 'gaining');
  }
  for (const d of s.drops) {
    if (s.t < d.at) continue;
    if (!ear!.landed.has(d.id)) {
      ear!.landed.add(d.id);
      noise('land', d.x, d.y, { loud: d.k === 'siege' ? 2 : 1.3 });
      if (d.k === 'siege') noise('boom', d.x, d.y, { loud: 0.4 });
    }
    dial(d.id, d.mixed ? -1 : d.capBy, d.cap, 7, d.x, d.y, 'prying');
  }
  for (const d of s.drops) {
    if (d.k === 'wagon' && d.cap >= 1 && d.capBy >= 0 && !d.mixed && !d.bar) {
      noise('creak', d.x, d.y, { v: 0.6 });
    }
  }
  const h = hourOf(s);
  const band = !!s.mission?.band?.length;
  if (ear!.hour < Sim.RULES.evening && h >= Sim.RULES.evening) playSound('accent', 'dusk');
  ear!.hour = h;
  if (band !== ear!.band) {
    ear!.band = band;
    playSound('accent', band ? 'muster' : 'march');
  }
}
