// The open air: wind always, water near a river, birds by day and crickets by night, all hushed by fighting.
import { goesOn } from './chance.ts';
import { exit } from './desk.ts';
import type { Desk } from './desk.ts';
import { addPart } from './graph.ts';
import { glide, holdNote, playTone } from './tones.ts';
import type { Mood } from './types.ts';

/** From this much darkness on it is night: crickets instead of birds. A share. */
const NIGHTFALL = 0.5;
/** With more fighting than this the animals are silent. A share. */
const FRIGHTENING = 0.4;

/** One sound that never stops, and the two things about it that change: how loud it is, and how high. */
interface Background {
  level: AudioParam;
  frequency: AudioParam;
}
/** The wind and the water, which never stop, and only grow louder or softer. */
export interface Air {
  wind: Background;
  water: Background;
  /** How hard the wind blows: a share. */
  windStrength: number;
}

/** How a kind of bird sings: short calls that each slide from one frequency to another, as shares of its own. */
interface Birdsong {
  /** It is this kind when chance gives a number below this, and none of the kinds before it. */
  below: number;
  /** How many calls. Missing means that chance decides. */
  calls?: number;
  /** Seconds from one call to the next. */
  every: number;
  from: number;
  to: number;
  /** How much lower each call is than the one before. */
  fall: number;
}
const BIRDS: Birdsong[] = [
  { below: 0.35, calls: 2, every: 0.19, from: 1.25, to: 1.1, fall: 0.3 },
  { below: 0.7, every: 0.085, from: 1, to: 1.3, fall: 0 },
  { below: 1, every: 0.12, from: 1, to: 0.8, fall: 0 },
];
/** The three hoots of an owl. */
const HOOTS = [
  { late: 0, seconds: 0.16 },
  { late: 0.42, seconds: 0.16 },
  { late: 0.6, seconds: 0.45 },
];

function addBackground(desk: Desk, frequency: number, sharpness: number): Background {
  const { context, random, softNoise } = desk;
  const level = addPart(context, 'Gain', { gain: 0 }, desk.toneFilter);
  const band = addPart(context, 'BiquadFilter', { type: 'bandpass', frequency, Q: sharpness }, level);
  const source = addPart(context, 'BufferSource', { buffer: softNoise, loop: true }, band);
  source.start(0, random() * 3);
  return { level: level.gain, frequency: band.frequency };
}

/** Lets wind and water begin, silent until `playAir` says how loud they are. */
export const createAir = (desk: Desk): Air => ({
  wind: addBackground(desk, 420, 0.6),
  water: addBackground(desk, 900, 0.5),
  windStrength: 0.5,
});

function playCrickets(desk: Desk, t: number, volume: number, pan: number): void {
  const frequency = 4100 + pan * 300;
  for (let i = 0; goesOn(desk.random, i, 3, 3); i++) {
    const chirp = { frequency, attack: 0.008, peak: 0.008 * volume, decay: 0.035 };
    playTone(desk, t + i * 0.055, { wave: 'sine', ...chirp, to: exit(desk, pan, 0.3, 0) });
  }
}

function playOwl(desk: Desk, t: number, volume: number, pan: number): void {
  for (const { late, seconds } of HOOTS) {
    holdNote(desk, t + late, {
      volume: 0.02 * volume,
      seconds,
      attack: 0.05,
      to: exit(desk, pan, 0.8, 0),
      overtones: [['sine', 370, 1]],
      wobble: 12,
    });
  }
}

function playBird(desk: Desk, t: number, volume: number, pan: number): void {
  const { random } = desk;
  const frequency = 2300 + random() * 1700;
  const kind = random();
  const { calls, every, from, to, fall } = BIRDS.find(({ below }) => kind < below)!; // `!`: chance never gives a 1
  const singsOn = (sung: number) => (calls ? sung < calls : goesOn(random, sung, 4, 3));
  for (let i = 0; singsOn(i); i++) {
    const at = t + i * every;
    const call = { frequency, attack: 0.012, peak: 0.014 * volume, decay: 0.07 };
    const source = playTone(desk, at, { wave: 'sine', ...call, to: exit(desk, pan, 0.6, 0) });
    glide(source, at, frequency * (from - i * fall), frequency * (to - i * fall), 0.07);
  }
}

/** Lets the wind turn, and now and then an animal be heard. For every fourth step of the music. */
export function playAir(desk: Desk, air: Air, t: number, mood: Mood): void {
  const { random } = desk;
  const { wind, water } = air;
  const { heat, calm, night = 0, air: openness = 1, wood = 0 } = mood;
  const hush = (1 - 0.7 * Math.min(1, heat * 1.5)) * (calm ? 0.6 : 1);
  air.windStrength = Math.max(0, Math.min(1, air.windStrength + (random() - 0.5) * 0.35));
  wind.level.setTargetAtTime(openness * hush * (0.012 + 0.03 * air.windStrength), t, 0.8);
  wind.frequency.setTargetAtTime(280 + 420 * air.windStrength, t, 1);
  water.level.setTargetAtTime(openness * hush * 0.075 * (mood.water || 0), t, 0.6);
  water.frequency.setTargetAtTime(700 + random() * 600, t, 0.25);
  if (calm || heat > FRIGHTENING || !openness) return;
  const volume = openness * (1 - heat * 2);
  const pan = random() * 1.6 - 0.8;
  if (night > NIGHTFALL) {
    if (random() < 0.3) playCrickets(desk, t, volume, pan);
    if (random() < 0.012 + 0.03 * wood) playOwl(desk, t, volume, pan);
  } else if (random() < 0.05 + 0.13 * wood) {
    playBird(desk, t, volume, pan);
  }
}
