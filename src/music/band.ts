// The band: plays the score step by step, each a sixteenth, and the accents that wait for the next one. What everybody plays is in band/.
import { ACCENTS } from './accents.ts';
import { playAir } from './air.ts';
import type { Air } from './air.ts';
import { chordIn, notesOf, PHRASE_BARS, placeIn, tuneByStep } from './band/bar-lines.ts';
import type { TuneNote } from './band/bar-lines.ts';
import type { Now } from './band/now.ts';
import { playMarch } from './band/march.ts';
import { playBass, playChord, playMurmur, playTune } from './band/melody.ts';
import { silentMurmur, writeMurmur } from './band/murmur.ts';
import type { Murmur } from './band/murmur.ts';
import { emptyProgramme, nextPiece } from './band/programme.ts';
import type { Programme } from './band/programme.ts';
import { leadFor, strengthFor } from './band/strength.ts';
import { tuneEcho } from './desk.ts';
import type { Desk } from './desk.ts';
import { keyOf } from './pitch.ts';
import type { AccentName, Accents, Answer, LeadName, Mood } from './types.ts';

/** With so many accents waiting, no other is taken. */
const MOST_WAITING = 4;
const SECONDS_IN_A_MINUTE = 60;
const SIXTEENTHS_IN_A_BEAT = 4;
/** The tone filter while the game waits, in Hz. */
const CLOSED = 750;

/** Everybody in the band, and where they are in the piece. */
export interface Band {
  desk: Desk;
  air: Air;
  programme: Programme;
  /** The tune of the piece that plays, by the step of the phrase. */
  tune: Map<number, TuneNote>;
  /** Who plays it now, or null while it rests. */
  lead: LeadName | null;
  murmur: Murmur;
  /** The accents for the next step, each with its detail. */
  waiting: [name: AccentName, detail: unknown][];
}

/** A band that has not played yet. */
export const createBand = (desk: Desk, air: Air): Band => ({
  desk,
  air,
  programme: emptyProgramme(),
  tune: new Map(),
  lead: null,
  murmur: silentMurmur(),
  waiting: [],
});

/** Lets an accent wait for the next step. With four waiting, or the same one, it is left out. */
export function addAccent<Name extends AccentName>(band: Band, name: Name, detail?: Accents[Name]): void {
  const { waiting } = band;
  if (waiting.length < MOST_WAITING && !waiting.some(([other]) => other === name)) {
    waiting.push([name, detail]);
  }
}

/** Puts on another piece if it is time for one, and sets the beat and the echo to it. */
function changePiece(band: Band, step: number, t: number, mood: Mood): void {
  const { desk, programme } = band;
  const piece = nextPiece(programme, desk.random, step, mood);
  if (!piece) return;
  desk.sounding.beat = SECONDS_IN_A_MINUTE / (piece.bpm * SIXTEENTHS_IN_A_BEAT);
  desk.sounding.isMajor = !!piece.major;
  tuneEcho(desk, t, desk.sounding.beat);
  band.tune = tuneByStep(piece);
}

/** Works out all there is to know about a step, and tells the desk which chord sounds from now on. */
function readNow(band: Band, step: number, t: number, mood: Mood): Now {
  const { desk, programme } = band;
  const { sounding } = desk;
  const piece = programme.piece!; // `changePiece` has seen to it that there is one
  const place = placeIn(piece, step - programme.startedAt);
  const strength = strengthFor(mood);
  if (place.inPhrase === 0) band.murmur = writeMurmur(desk.random, mood.size, piece.len);
  if (place.inTwoBars === 0) {
    const round = Math.floor(place.bar / PHRASE_BARS) + programme.firstRound;
    sounding.key = keyOf(mood.day);
    band.lead = leadFor(piece, round, strength, mood);
  }
  const chord = chordIn(piece, place.bar);
  sounding.note = notesOf(chord, sounding.key);
  sounding.root = chord[0] + sounding.key;
  return {
    ...sounding,
    ...place,
    ...strength,
    step,
    piece,
    mood,
    lead: band.lead,
    tuneNote: band.tune.get(place.inPhrase),
    murmur: band.murmur,
  };
}

/** Plays the accents that waited for this step. */
function playAccents({ desk, waiting }: Band, now: Now): void {
  for (const [name, detail] of waiting.splice(0)) {
    // `addAccent` takes only a detail that belongs to its name, so any recipe can be handed what waits with its name
    const answer = ACCENTS[name] as Answer<unknown> | undefined;
    answer?.(desk, now, detail);
  }
}

/** Opens the tone filter with the fighting, and closes it by night and while the game waits, unless an accent is to be heard. */
function setTone({ sounding, toneFilter }: Desk, { t, step, mood }: Now): void {
  const isClosed = mood.calm && step >= sounding.brightUntil;
  const open = (5200 + mood.heat * 6000) * (1 - 0.25 * (mood.night || 0));
  toneFilter.frequency.setTargetAtTime(isClosed ? CLOSED : open, t, 0.25);
}

/** Plays one step, which begins at `t`, and says how many seconds it lasts. */
export function playStep(band: Band, step: number, t: number, mood: Mood): number {
  const { desk, air } = band;
  desk.sounding.t = t;
  changePiece(band, step, t, mood);
  const now = readNow(band, step, t, mood);
  playChord(desk, now);
  if (step >= desk.sounding.soloUntil) {
    playTune(desk, now);
    playMurmur(desk, now);
    playBass(desk, now);
    if (!mood.calm) playMarch(desk, now);
  }
  playAccents(band, now);
  if (step % 4 === 0) playAir(desk, air, t, mood);
  setTone(desk, now);
  return desk.sounding.beat;
}
