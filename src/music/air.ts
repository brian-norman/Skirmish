// The open air: wind, water, birds and crickets.
import { each } from './chance.ts';
import type { Desk } from './desk.ts';
import type { Tones } from './tones.ts';
import type { Mood } from './types.ts';

export function makeAir({ rnd, node, tone, soft4, out }: Desk, { osc, glideTo, sing }: Tones) {
  // The open air: wind always, water near a river, birds by day and crickets by night, all hushed by fighting
  // One sound that never stops, and the two things about it that change: how loud it is, and how high
  const bed = (f: number, Q: number): [loudness: AudioParam, frequency: AudioParam] => {
    const g = node('Gain', { gain: 0 }, tone);
    const q = node('BiquadFilter', { type: 'bandpass', frequency: f, Q }, g);
    const b = node('BufferSource', { buffer: soft4, loop: true }, q);
    b.start(0, rnd() * 3);
    return [g.gain, q.frequency];
  };
  const [windy, gust] = bed(420, 0.6);
  const [wet, ripple] = bed(900, 0.5);
  let blow = 0.5;
  function breathe(t: number, m: Mood, night: number) {
    const hush = (1 - 0.7 * Math.min(1, m.heat * 1.5)) * (m.calm ? 0.6 : 1);
    const air = m.air ?? 1;
    blow = Math.max(0, Math.min(1, blow + (rnd() - 0.5) * 0.35));
    windy.setTargetAtTime(air * hush * (0.012 + 0.03 * blow), t, 0.8);
    gust.setTargetAtTime(280 + 420 * blow, t, 1);
    wet.setTargetAtTime(air * hush * 0.075 * (m.water || 0), t, 0.6);
    ripple.setTargetAtTime(700 + rnd() * 600, t, 0.25);
    if (m.calm || m.heat > 0.4 || !air) return;
    const quiet = air * (1 - m.heat * 2);
    const pan = rnd() * 1.6 - 0.8;
    if (night > 0.5) {
      if (rnd() < 0.3) {
        for (let i = 0; i < 3 + rnd() * 3; i++) {
          osc('sine', 4100 + pan * 300, t + i * 0.055, 0.008, 0.008 * quiet, 0.035, out(pan, 0.3, 0));
        }
      }
      if (rnd() < 0.012 + 0.03 * (m.wood || 0)) {
        each([0, 0.42, 0.6], (d, i) =>
          sing(t + d, 0.02 * quiet, i === 2 ? 0.45 : 0.16, 0.05, out(pan, 0.8, 0), [['sine', 370, 1]], 12),
        );
      }
    } // an owl
    else if (rnd() < 0.05 + 0.13 * (m.wood || 0)) {
      const f = 2300 + rnd() * 1700;
      const kind = rnd(); // three kinds of bird
      for (let i = 0; i < (kind < 0.35 ? 2 : 4 + rnd() * 3); i++) {
        const a = t + i * (kind < 0.35 ? 0.19 : kind < 0.7 ? 0.085 : 0.12);
        const o = osc('sine', f, a, 0.012, 0.014 * quiet, 0.07, out(pan, 0.6, 0));
        glideTo(
          o,
          f * (kind < 0.35 ? 1.25 - i * 0.3 : 1),
          f * (kind < 0.35 ? 1.1 - i * 0.3 : kind < 0.7 ? 1.3 : 0.8),
          a,
          0.07,
        );
      }
    }
  }

  return breathe;
}
