// Envelopes: how loud a sound is from its beginning to its end.

/** As good as silent. An exponential ramp can come near 0 but never reach it, and browsers refuse to try. */
export const SILENT = 0.0001;

/** From silence to `peak` in `attack` seconds, and away again in `decay` seconds. */
export function riseAndFade(level: AudioParam, t: number, attack: number, peak: number, decay: number): void {
  level.setValueAtTime(SILENT, t);
  level.linearRampToValueAtTime(peak, t + attack);
  level.exponentialRampToValueAtTime(SILENT, t + attack + decay);
}

/** At `peak` from the first moment, and away in `decay` seconds. */
export function strikeAndFade(level: AudioParam, t: number, peak: number, decay: number): void {
  level.setValueAtTime(peak, t);
  level.exponentialRampToValueAtTime(SILENT, t + decay);
}
