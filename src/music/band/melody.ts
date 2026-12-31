// The parts of the band with a pitch that is held or sung: the chord, the tune, the murmur under it, and the bass.
import type { Desk } from '../desk.ts';
import { bass, brass, choir, flute, pad, strings, whistle } from '../instruments/held.ts';
import { glass, mallet, pluck } from '../instruments/struck.ts';
import { OCTAVE } from '../pitch.ts';
import type { Lead, LeadName } from '../types.ts';
import { chordIn, isNewChord } from './bar-lines.ts';
import type { Now } from './now.ts';
import { isLoud, pitchOfSign } from './signs.ts';

/** With more of the army than this the choir joins in. By night it always does. A share. */
const CHOIR_FROM = 0.35;
/** A tune note is let go a little before the next one. A share of its length. */
const LEGATO = 0.92;

/** How each instrument plays the tune: soft voices while it is quiet, brass once it is loud. They are brought to about the same loudness here. */
const LEADS: Record<LeadName, Lead> = {
  flute: (desk, t, pitch, volume, seconds) => flute(desk, t, pitch + OCTAVE, volume * 0.8, seconds),
  whistle: (desk, t, pitch, volume, seconds) => whistle(desk, t, pitch + OCTAVE, volume * 0.55, seconds),
  glass: (desk, t, pitch, volume) => glass(desk, t, pitch + OCTAVE, volume * 1.1, 0.25),
  pluck: (desk, t, pitch, volume) => {
    pluck(desk, t, pitch, volume * 1.9, 0.25);
    pluck(desk, t + 0.012, pitch + OCTAVE, volume * 0.6, 0.5);
  },
  strings,
  horn: (desk, t, pitch, volume, seconds) => brass(desk, t, pitch, volume * 0.75, seconds, 0.25),
  brass: (desk, t, pitch, volume, seconds) => {
    brass(desk, t, pitch, volume, seconds, 0.25);
    strings(desk, t, pitch + OCTAVE, volume * 0.55, seconds);
  },
};

/** The chord that lies under everything, whenever there is a new one, and the choir on it. */
export function playChord(desk: Desk, now: Now): void {
  const { t, piece, bar, key, note, force, mood } = now;
  if (!isNewChord(piece, now)) return;
  const seconds = piece.hold * piece.len * now.beat;
  const pitches = chordIn(piece, bar)
    .slice(1)
    .map((pitch) => pitch + key);
  pad(desk, t, pitches, piece.dark ? 0.032 : 0.026, seconds);
  if (piece.choir && !mood.calm && (force > CHOIR_FROM || (mood.night || 0) > 0.5)) {
    choir(desk, t, [note(1), note(2), note(3)], 0.03 + 0.04 * force, seconds);
  }
}

/** The note of the tune that begins now, if there is one. */
export function playTune(desk: Desk, { t, beat, key, lead, tuneNote, force }: Now): void {
  if (!lead || !tuneNote) return;
  const volume = lead === 'brass' ? 0.05 + 0.03 * force : 0.05 + 0.02 * force;
  LEADS[lead](desk, t, tuneNote.pitch + key, volume, tuneNote.sixteenths * beat * LEGATO);
}

/** Mallets, and glass above them in every other pair of bars. They keep back while there is a tune. */
export function playMurmur(desk: Desk, now: Now): void {
  const { t, step, bar, inBar, note, lead, heat, mood, murmur } = now;
  const volume = (mood.calm ? 0.45 : 1) * (lead ? 0.6 : 1);
  const low = murmur.low[inBar];
  if (low !== null) {
    const accent = inBar % 4 ? 0.08 : 0.12;
    const pan = inBar % 2 ? 0.28 : -0.22;
    mallet(desk, t, note(low) + OCTAVE, accent * volume * (1 - heat * 0.35), pan);
  }
  const high = murmur.high[step % murmur.high.length];
  if (high !== null && bar % 4 > 1) {
    glass(desk, t, note(high) + OCTAVE, 0.032 * volume, 0.5 * Math.sin(step * 0.7));
  }
}

/** The bass. While the game waits only its loud notes are played. */
export function playBass(desk: Desk, { t, beat, inBar, piece, root, heat, mood }: Now): void {
  const sign = piece.bass[inBar];
  if (sign === '.' || (mood.calm && !isLoud(sign))) return;
  const volume = (isLoud(sign) ? 0.21 : 0.12) * (1 - 0.35 * heat);
  bass(desk, t, pitchOfSign(sign, root) - OCTAVE, volume, (isLoud(sign) ? 6 : 3) * beat);
}
