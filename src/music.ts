// A score that plays itself, and every sound in the game. No recordings: each note is synthesised, on one shared beat.
// The pieces are in songs.ts. How much of the army plays follows the war: a lone flute and distant drums while it is
// quiet, then low brass, and full snare, timpani and driving strings as the fighting builds. A new day brings a new key and
// usually a new piece. There are four ways to make a sound:
//   accent  an answer in tune and on the beat (a capture, a crown), played by the orchestra
//   fx      a noise from a place on the map (steel, stone, a falling bomb), at once, panned to where it is
//   touch   the player's own hand, at once and dry
//   air     wind, water, birds and crickets, which follow the camera and the clock
//
// This is all that the rest of the game sees of it. Where things are, in music/. Each file uses only what stands above it:
//   types.ts            the names of all sounds, and what the rest works with
//   pitch.ts, chance.ts keys and notes as numbers, and chance
//   desk.ts             what every sound goes through on its way out
//   tones.ts            what the instruments and noises are made of
//   instruments.ts      the orchestra
//   answers.ts, noises.ts, touches.ts, air.ts    the four ways to make a sound
//   band.ts             which piece plays, and what everybody plays of it
//   engine.ts           all of that together, on one audio context
//   mood.ts             what the score goes by
//   player.ts           the orchestra of this page
//   listening.ts        what is heard of the war
import { createEngine } from './music/engine.ts';
import { feed } from './music/listening.ts';
import { counts, playSound, orchestra, setSound, wake } from './music/player.ts';
import type { AccentName, Accents, TouchName, Touches } from './music/types.ts';

export type * from './music/types.ts';

/** All sound of the game. It has one set of ears and one orchestra, whatever war is on. */
export const Music = {
  /** Starts the sound, or starts it again. Only does something after a tap or key. */
  wake,
  /** Sound on, or off. */
  set: setSound,
  feed,
  engine: createEngine,
  /** How often each sound has been heard. */
  counts,
  /** An answer in tune, on the next beat. */
  accent: <Name extends AccentName>(a: Name, k?: Accents[Name]) => playSound('accent', a, k),
  /** The player's own hand, at once. */
  touch: <Name extends TouchName>(a: Name, k?: Touches[Name]) => playSound('touch', a, k),
  /** Whether sound is running, as the browser says it, or `none` before the first tap. */
  get state(): AudioContextState | 'none' {
    return orchestra.context ? orchestra.context.state : 'none';
  },
  /** Steps of music played so far. */
  get steps(): number {
    return orchestra.step;
  },
};
