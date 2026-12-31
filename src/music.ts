// A score that plays itself, and every sound in the game. No recordings: each note is synthesised, on one shared beat.
// The pieces are in songs.ts. How much of the army plays follows the war: a lone flute and distant drums while it is
// quiet, then low brass, and full snare, timpani and driving strings as the fighting builds. A new day brings a new key and
// usually a new piece. There are four ways to make a sound:
//   accent  an answer in tune and on the beat (a capture, a crown), played by the orchestra
//   fx      a noise from a place on the map (steel, stone, a falling bomb), at once, panned to where it is
//   touch   the player's own hand, at once and dry
//   air     wind, water, birds and crickets, which follow the camera and the clock
//
// This is all that the rest of the game sees of it. Where things are, in music/. Each file uses only what stands above it, and none go round in a circle:
//   types.ts            the names of all sounds, and what the rest works with
//   chance.ts, pitch.ts, samples.ts    chance, notes and noise as numbers
//   graph.ts, envelope.ts    the parts of the audio graph, and how loud a sound is from beginning to end
//   desk.ts             what every sound goes through on its way out
//   tones.ts            what instruments and noises are made of
//   instruments/        the orchestra: held.ts, struck.ts and drums.ts
//   accents.ts, noises.ts, touches.ts, air.ts    how each sound of the four kinds is made. The accents are in accents/
//   band.ts             the score, step by step: which piece plays (band/programme.ts), and what everybody plays of it (melody.ts, march.ts)
//   engine.ts           all of that together, on one audio context
//   player.ts           the orchestra of this page: starting it, and keeping it ahead of the clock
//   hearing.ts          how loud a noise is from here, and how soon it may be heard again
//   mood.ts             what the score goes by, read from the war
//   ear.ts              what a listener remembers of the war
//   heard-events.ts, melee.ts, unannounced.ts    which sounds the war makes
//   listening.ts        one frame of the war after the other
//
// In all of it `t` is a moment in seconds on the clock of the audio context, always a little ahead of now. Volumes are gains.
import { createEngine } from './music/engine.ts';
import { feed } from './music/listening.ts';
import { counts, orchestra, playAccent, playTouch, setSound, wake } from './music/player.ts';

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
  accent: playAccent,
  /** The player's own hand, at once. */
  touch: playTouch,
  /** Whether sound is running, as the browser says it, or `none` before the first tap. */
  get state(): AudioContextState | 'none' {
    return orchestra.context ? orchestra.context.state : 'none';
  },
  /** Steps of music played so far. */
  get steps(): number {
    return orchestra.step;
  },
};
