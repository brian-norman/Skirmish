// The parts of the band that march: drums, hammers, the low brass and strings, and boots. They are silent while the game waits.
import type { Desk } from '../desk.ts';
import { kick, roll, snare, timpani, tom } from '../instruments/drums.ts';
import { brass, chug } from '../instruments/held.ts';
import { anvil, wood } from '../instruments/struck.ts';
import { OCTAVE } from '../pitch.ts';
import { playNoise } from '../tones.ts';
import type { Now } from './now.ts';
import { hardnessOf, loudnessOfSign, pitchOfSign, tomOfSign } from './signs.ts';

/** The least of the army, or of fighting, with which something joins in. All are shares. */
const FULL_SNARE_FROM = 0.35;
const HATS_FROM = 0.3;
const BRASS_FROM = 0.4;
const KICK_FROM = 0.3;
const ROLL_FROM = 0.3;
const EXTRA_TIMPANI_FROM = 0.45;
const LOW_STRINGS_FROM = 0.15;
/** An urgent piece never has less drive than this. A share. */
const URGENCY = 0.5;

/** Left, right. In a battle one more, on the way to the next. */
function playTimpani(desk: Desk, { t, inBar, piece, root, heat, force }: Now): void {
  const sign = piece.timp[inBar];
  if (sign !== '.') {
    timpani(desk, t, pitchOfSign(sign, root), (0.1 + 0.12 * force) * loudnessOfSign(sign) * 1.15);
  }
  if (heat > EXTRA_TIMPANI_FROM && inBar % 8 === 6) timpani(desk, t, root, 0.14 * heat);
}

/** The snare drum. While little of the army plays, only its strokes on the beat. */
function playSnare(desk: Desk, { t, inBar, piece, force }: Now): void {
  const volume = hardnessOf(piece.snare[inBar]) * (0.012 + 0.075 * force);
  if (volume && (force > FULL_SNARE_FROM || inBar % 4 === 0)) snare(desk, t, volume);
}

function playToms(desk: Desk, { t, inBar, piece, force }: Now): void {
  const sign = piece.toms?.[inBar] || '.';
  if (sign !== '.') tom(desk, t, tomOfSign(sign), (0.07 + 0.16 * force) * loudnessOfSign(sign));
}

/** What keeps time besides the drums: a hi-hat, a hammer on an anvil, a clock. */
function playTicking(desk: Desk, { t, inBar, piece, force }: Now): void {
  const hat = piece.hats && force > HATS_FROM ? hardnessOf(piece.hats[inBar]) : 0;
  if (hat) {
    playNoise(desk, t, { volume: hat * (0.03 + 0.05 * force), pan: 0.5, frequency: 8200, decay: 0.045 });
  }
  const hammer = piece.anvil ? hardnessOf(piece.anvil[inBar]) : 0;
  if (hammer) anvil(desk, t, hammer * (0.02 + 0.025 * force), 0.5, { frequency: 1240, decay: 0.3 });
  if (piece.clock && inBar % 2 === 0) wood(desk, t, inBar % 4 ? 1500 : 1900, 0.035, -0.5);
}

/** A roll that leads into the next phrase. */
function playRoll(desk: Desk, { t, bar, inBar, piece, heat }: Now): void {
  if (heat > ROLL_FROM && bar % 4 === 3 && inBar === piece.len - 8) roll(desk, t, 8, 0.07 * heat);
}

/** Whether the low brass has its call: in a battle always, and otherwise while the tune rests. */
function hasCall({ bar, lead, heat, force }: Now): boolean {
  if (force <= BRASS_FROM) return false;
  if (heat > 0.7) return true;
  const isFirstPair = bar % 4 < 2;
  return !lead && (heat > 0.3 || isFirstPair);
}

/** The low brass. Under a tune it is lower and softer, and without one a second player joins in below. */
function playCall(desk: Desk, now: Now): void {
  if (!hasCall(now)) return;
  const { t, inTwoBars, piece, note, lead, heat, force } = now;
  const volume = 0.045 + 0.055 * force;
  for (const [at, degree, sixteenths] of piece.call) {
    if (at !== inTwoBars) continue;
    const seconds = sixteenths * now.beat * 0.85;
    brass(desk, t, note(degree) - (lead ? OCTAVE : 0), volume * (lead ? 0.7 : 1), seconds);
    if (heat > 0.35 && !lead) brass(desk, t, note(degree) - OCTAVE, volume * 0.9, seconds, 0.25);
  }
}

/** The low strings, which drive it on once there is fighting. */
function playLowStrings(desk: Desk, { t, inBar, piece, root, heat }: Now): void {
  const drive = Math.max(heat, piece.urgent ? URGENCY : 0);
  const sign = piece.chug[inBar];
  if (drive <= LOW_STRINGS_FROM || sign === '.') return;
  chug(desk, t, pitchOfSign(sign, root), 0.08 * loudnessOfSign(sign) * drive);
}

/** Three boots, in time with the drums but not quite together, when troops march on the screen. */
function playBoots(desk: Desk, { t, inBar, mood }: Now): void {
  if (!mood.march || inBar % 4 !== 0) return;
  const isLeft = inBar % 8 === 0;
  for (let i = 0; i < 3; i++) {
    playNoise(desk, t + i * 0.013 + desk.random() * 0.012, {
      volume: 0.13 * mood.march,
      pan: i * 0.25 - 0.25,
      frequency: isLeft ? 340 : 420,
      decay: 0.07,
      room: 0.3,
    });
  }
}

/** Everything that marches at this step. */
export function playMarch(desk: Desk, now: Now): void {
  playTimpani(desk, now);
  playSnare(desk, now);
  playToms(desk, now);
  playTicking(desk, now);
  playRoll(desk, now);
  playCall(desk, now);
  playLowStrings(desk, now);
  if (now.heat > KICK_FROM && now.inBar % 4 === 0) kick(desk, now.t, 0.2 * now.heat);
  playBoots(desk, now);
}
