// What is heard although no event tells of it: dials that fill, crates that touch down, the evening, and a foe on the move.
import * as Sim from '../sim.ts';
import type { DropId, PlayerId, StructId } from '../sim/types.ts';
import { hear, isFoeGathering } from './ear.ts';
import type { Frame } from './ear.ts';
import { hourOf } from './mood.ts';
import { playAccent } from './player.ts';

/** A dial makes a sound at each of so many parts of it. */
const PARTS_OF_BUILDING = 6;
const PARTS_OF_CRATE = 7;

/** Something that is being taken. */
interface Dial {
  id: StructId | DropId;
  x: number;
  y: number;
  /** Who is filling it, and how full it is: a share. */
  capBy: PlayerId;
  cap: number;
}

/** Makes a sound when you have filled another part of a dial. */
function noteDial(frame: Frame, dial: Dial, parts: number, noise: 'gaining' | 'prying'): void {
  const { ear, me } = frame;
  const before = ear.dials.get(dial.id);
  const filled = dial.capBy === me ? Math.floor(dial.cap * parts) : -1;
  if (filled === before) return;
  ear.dials.set(dial.id, filled);
  if (before !== undefined && filled > 0 && filled > before) {
    hear(frame, noise, dial.x, dial.y, { k: filled });
  }
}

/** Buildings: a bell when somebody is at one of yours, heard as well from anywhere, and the dials of those you take. */
function noteBuildings(frame: Frame): void {
  for (const struct of frame.s.structs) {
    if (struct.o === frame.me && struct.capBy >= 0) {
      hear(frame, 'alarm', struct.x, struct.y, { v: 1, far: 0 });
    }
    noteDial(frame, struct, PARTS_OF_BUILDING, 'gaining');
  }
}

/** Crates: when they touch down, and the dials of those you open. */
function noteCrates(frame: Frame): void {
  const { s, ear } = frame;
  for (const drop of s.drops) {
    if (s.t < drop.at) continue;
    const { x, y } = drop;
    if (!ear.landed.has(drop.id)) {
      ear.landed.add(drop.id);
      hear(frame, 'land', x, y, { loud: drop.k === 'siege' ? 2 : 1.3 });
      if (drop.k === 'siege') hear(frame, 'boom', x, y, { loud: 0.4 });
    }
    const capBy = drop.mixed ? Sim.NOBODY : drop.capBy;
    noteDial(frame, { id: drop.id, x, y, capBy, cap: drop.cap }, PARTS_OF_CRATE, 'prying');
  }
}

/** Wagons creak while somebody walks them home. */
function noteWagons(frame: Frame): void {
  for (const { k: kind, x, y, cap, capBy, mixed, bar } of frame.s.drops) {
    if (kind === 'wagon' && cap >= 1 && capBy >= 0 && !mixed && !bar) hear(frame, 'creak', x, y, { v: 0.6 });
  }
}

/** The bell at the beginning of the evening. */
function noteEvening({ s, ear }: Frame): void {
  const hour = hourOf(s);
  if (ear.hour < Sim.RULES.evening && hour >= Sim.RULES.evening) playAccent('dusk');
  ear.hour = hour;
}

/** The mission's foe calls troops together, or sets off with them. */
function noteFoe({ s, ear }: Frame): void {
  const isGathering = isFoeGathering(s);
  if (isGathering === ear.isFoeGathering) return;
  ear.isFoeGathering = isGathering;
  playAccent(isGathering ? 'muster' : 'march');
}

/** Lets everything be heard that has changed since the last frame without an event. */
export function hearUnannounced(frame: Frame): void {
  noteBuildings(frame);
  noteCrates(frame);
  noteWagons(frame);
  noteEvening(frame);
  noteFoe(frame);
}
