// What the score goes by, read from the war: which pieces suit it, how dark it is, how much fighting there is, and what is round the camera.
import * as Campaign from '../campaign.ts';
import * as Sim from '../sim.ts';
import { SETS } from '../songs.ts';
import type { SetName } from '../songs.ts';
import type { SeenWar } from '../seen.ts';
import type { PlayerId } from '../sim/types.ts';
import type { Ears } from './hearing.ts';
import type { Mood } from './types.ts';

const { RULES } = Sim;

const NOON = 12;
/** How many hours it takes to get dark, and light. */
const TWILIGHT = 1.5;
/** So many troops on the map make the biggest war there is for the music, */
const BIGGEST_WAR = 260;
/** and so many on the march on the screen the loudest boots. */
const MOST_FEET = 45;
/** Water and forests are heard from so far beyond the screen, in map units. */
const EARSHOT = 60;

/** How much one duel adds to the pulse of the fighting, and how many seconds that takes to die down to a third or so. */
const DUEL = 0.09;
const PULSE_SECONDS = 2.4;
/** The heat when somebody is at one of your buildings, whatever else goes on. */
const RAID = 0.45;
/** How fast the heat follows the pulse up, and down: shares of the way for each second. */
const HEATING = 2;
const COOLING = 0.5;

/** The most, or the least, that a share can be. */
const share = (value: number) => Math.max(0, Math.min(1, value));

/** The hour of the day in the war, from 0 to 24. */
export const hourOf = (s: SeenWar): number => ((s.t / RULES.daySeconds) % 1) * 24;

/** How dark it is: a share. */
export const darknessAt = (hour: number): number =>
  share(hour < NOON ? 1 - hour / TWILIGHT : (hour - RULES.evening) / TWILIGHT);

/** Which pieces suit the war, as `me` or, with null, somebody who only watches. */
export function setFor(s: SeenWar, me: PlayerId | null): SetName {
  const player = me === null ? undefined : s.players[me];
  if (player?.stand && player.alive) return 'stand';
  if (Campaign.isMissionWar(s)) {
    const tune = Campaign.tune(s);
    return tune in SETS ? tune : 'war';
  }
  const alive = s.players.filter((one) => one.alive).length;
  return player?.alive && s.players.length > 2 && alive === 2 ? 'last' : 'war';
}

/** How loud the boots of those are who march on the screen: a share. */
function marchingOn(s: SeenWar, { x, y }: { x: number; y: number }, halfWidth: number, halfHeight: number) {
  let feet = 0;
  for (const troop of s.troops) {
    if (troop.moving && Math.abs(troop.x - x) < halfWidth && Math.abs(troop.y - y) < halfHeight) feet++;
  }
  return Math.min(1, feet / MOST_FEET);
}

/** How near the nearest water is to a place: a share, 1 in the water and 0 at `reach`. */
function nearnessOfWater(s: SeenWar, x: number, y: number, reach: number): number {
  if (!s.river.length && !s.lakes.length && !s.coast.length) return 0;
  const distance = Sim.deep(s, x, y) ? 0 : Math.min(Sim.riverDist(s, x, y), Sim.shoreDist(s, x, y));
  return Math.max(0, 1 - distance / reach);
}

/** What is on the march round the camera, and how near water and forests are. All shares, and less from high up. */
function surroundings(s: SeenWar, { camera, width, height }: Ears): Pick<Mood, 'march' | 'water' | 'wood'> {
  if (!camera) return { march: 0, water: 0, wood: 0 };
  const { x, y, z } = camera;
  const halfWidth = width / 2 / z;
  const halfHeight = height / 2 / z;
  const zoom = Math.min(1, z);
  const reach = Math.min(halfWidth, halfHeight) + EARSHOT;
  let wood = 0;
  for (const [woodX, woodY, radius] of s.woods) {
    const distance = Math.sqrt((woodX - x) ** 2 + (woodY - y) ** 2) - radius;
    wood = Math.max(wood, zoom * (1 - distance / reach));
  }
  return {
    march: marchingOn(s, camera, halfWidth, halfHeight) * zoom,
    water: nearnessOfWater(s, x, y, reach) * zoom,
    wood: share(wood),
  };
}

/** What only has to be looked at now and then: the set of pieces, the time of day, and what is round the camera. */
export function lookAround(s: SeenWar, me: PlayerId | null, ears: Ears): Partial<Mood> {
  const isWatching = me === null;
  return {
    night: darknessAt(hourOf(s)),
    air: isWatching ? 0.5 : 1,
    set: setFor(s, me),
    ...surroundings(s, isWatching ? { ...ears, camera: null } : ears),
  };
}

/** How the fighting is felt: `duels` make it jump, and it dies away. A share. */
export const nextPulse = (pulse: number, duels: number, seconds: number): number =>
  Math.min(1, pulse * Math.exp(-seconds / PULSE_SECONDS) + duels * DUEL);

/** The heat of the music follows the pulse of the fighting, faster up than down. A raid keeps it from cooling down. */
export function nextHeat(heat: number, pulse: number, isRaided: boolean, seconds: number): number {
  const aim = Math.max(isRaided ? RAID : 0, pulse);
  return heat + (aim - heat) * Math.min(1, seconds * (aim > heat ? HEATING : COOLING));
}

/** How big a war of so many troops is: a share. */
export const sizeOf = (troops: number): number => Math.min(1, troops / BIGGEST_WAR);
