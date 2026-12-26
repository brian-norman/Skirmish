'use strict';
// A score that plays itself. No recordings: every note is synthesised, on one shared beat.
// The army's size adds notes, fighting adds drums, each new day changes key, and captures
// and buildings answer in tune with whatever chord is sounding.
(root => {
const BEAT = 60 / 100 / 4;                          // one sixteenth at 100 bpm
const CHORDS = [[50, 57, 61, 64, 66], [47, 54, 57, 62, 66], [43, 50, 57, 59, 66], [45, 52, 57, 59, 64]];
const KEYS = [0, 5, -2, 3, -4, 1, -5];              // one per weekday
const hz = m => 440 * 2 ** ((m - 69) / 12);
function dice(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const spread = (hits, len) => Array.from({ length: len }, (_, i) => (i * hits) % len < hits); // evenly spaced hits

function engine(ctx, seed = 1) {
  const rnd = dice(seed), node = (k, set, to) => { const n = ctx['create' + k](); for (const p in set) n[p] instanceof AudioParam ? n[p].value = set[p] : n[p] = set[p]; if (to) n.connect(to); return n; };
  const master = node('Gain', { gain: 1.5 }, ctx.destination);
  const comp = node('DynamicsCompressor', { threshold: -16, ratio: 3.5, attack: 0.01, release: 0.25 }, master);
  const tone = node('BiquadFilter', { type: 'lowpass', frequency: 9000, Q: 0.3 }, comp);
  // Room and echo
  const len = ctx.sampleRate * 1.7 | 0, ir = ctx.createBuffer(2, len, ctx.sampleRate);
  for (let c = 0; c < 2; c++) { const d = ir.getChannelData(c); let lp = 0; for (let i = 0; i < len; i++) { lp += ((rnd() * 2 - 1) - lp) * 0.35; d[i] = lp * (1 - i / len) ** 3; } }
  const room = node('Convolver', { buffer: ir }, node('Gain', { gain: 0.55 }, tone));
  const back = node('Gain', { gain: 0.36 }), echo = node('Delay', { delayTime: BEAT * 3 }, node('BiquadFilter', { type: 'lowpass', frequency: 2400 }, tone));
  echo.connect(back); back.connect(echo);
  const hiss = ctx.createBuffer(1, ctx.sampleRate * 0.2 | 0, ctx.sampleRate); { const d = hiss.getChannelData(0); for (let i = 0; i < d.length; i++) d[i] = rnd() * 2 - 1; }

  const lanes = new Map(); // shared exits (dry, room, echo) at five stereo positions, so notes stay cheap
  function out(pan, wet, ech) {
    pan = Math.round(pan * 4) / 4; const k = pan + '|' + wet + '|' + ech; if (lanes.has(k)) return lanes.get(k);
    const p = node('StereoPanner', { pan }, tone); if (wet) p.connect(node('Gain', { gain: wet }, room)); if (ech) p.connect(node('Gain', { gain: ech }, echo));
    lanes.set(k, p); return p; }
  const free = (src, ...rest) => { src.onended = () => { for (const n of [src, ...rest]) n.disconnect(); }; };
  function osc(type, f, t, a, peak, d, to, det = 0) {
    const g = node('Gain', { gain: 0 }, to), o = node('Oscillator', { type, frequency: f, detune: det }, g);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(peak, t + a); g.gain.exponentialRampToValueAtTime(0.0001, t + a + d); o.start(t); o.stop(t + a + d + 0.02); free(o, g); return o; }
  const mallet = (t, m, v, pan) => { const o = out(pan, 0.35, 0.3), f = hz(m); osc('sine', f, t, 0.004, v, 0.55, o); osc('sine', f * 3.93, t, 0.002, v * 0.22, 0.09, o); osc('triangle', f, t, 0.004, v * 0.18, 0.2, o); };
  const glass = (t, m, v, pan) => { const o = out(pan, 0.8, 0.35), f = hz(m); osc('sine', f, t, 0.012, v, 1.5, o); osc('sine', f * 2.005, t, 0.01, v * 0.25, 0.7, o); };
  const bass = (t, m, v, d) => { const o = out(0, 0.05, 0), f = hz(m); osc('sine', f, t, 0.012, v, d, o); osc('triangle', f * 2, t, 0.01, v * 0.22, d * 0.5, o); };
  const soft = node('BiquadFilter', { type: 'lowpass', frequency: 900, Q: 0.4 }, out(0, 0.6, 0));
  const pad = (t, notes, v, d) => { const f = soft;
    notes.forEach((m, i) => [-6, 6].forEach(det => { const g = node('Gain', { gain: 0 }, f), o = node('Oscillator', { type: i ? 'triangle' : 'sine', frequency: hz(m + 12), detune: det }, g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.4); g.gain.setValueAtTime(v, t + d * 0.75); g.gain.linearRampToValueAtTime(0, t + d * 1.3); o.start(t); o.stop(t + d * 1.3 + 0.05); free(o, g); })); };
  const kick = (t, v) => { const o = osc('sine', 110, t, 0.003, v, 0.24, out(0, 0.05, 0)); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(43, t + 0.1); };
  const tick = (t, v, pan, f = 7000, d = 0.05) => { const g = node('Gain', { gain: 0 }, out(pan, 0.12, 0)), q = node('BiquadFilter', { type: 'bandpass', frequency: f, Q: 1.1 }, g), n = node('BufferSource', { buffer: hiss }, q);
    g.gain.setValueAtTime(v, t); g.gain.exponentialRampToValueAtTime(0.0001, t + d); n.start(t); n.stop(t + d + 0.02); free(n, q, g); };

  // Phrases are written once, repeated, then rewritten: repetition is what makes it a tune.
  let tune = [], high = [], key = 0;
  function write(size) {
    let at = 1 + Math.floor(rnd() * 3);
    const on = spread(5 + Math.round(size * 4), 16), turn = Math.floor(rnd() * 4);
    tune = on.map((_, i) => { if (!on[(i + turn) % 16]) return null; at = Math.max(0, Math.min(7, at + Math.floor(rnd() * 5) - 2)); return at; });
    const h = spread(2 + Math.round(size * 2), 12); high = h.map(x => x ? 2 + Math.floor(rnd() * 3) : null);
  }
  const accents = [];
  function step(n, t, m) { // m: {size 0..1, heat 0..1, day, calm, demo}
    const at = n % 16, bar = Math.floor(n / 16), chord = CHORDS[Math.floor(bar / 2) % 4];
    if (n % 128 === 0) write(m.size);
    if (n % 32 === 0) { key = KEYS[m.day % 7]; pad(t, chord.slice(1).map(x => x + key), 0.028, 32 * BEAT); }
    const note = i => chord[i % 5] + 12 * Math.floor(i / 5) + key, lift = m.calm ? 0.45 : 1;
    if (tune[at] !== null) mallet(t, note(tune[at]) + 12, (at % 4 ? 0.105 : 0.15) * lift, at % 2 ? 0.28 : -0.22);
    const h = high[n % 12]; if (h !== null && (bar % 4 > 0 || m.size > 0.3)) glass(t, note(h) + 24, 0.045 * lift, 0.5 * Math.sin(n * 0.7));
    if (at === 0) bass(t, chord[0] - 12 + key, 0.24, 1.1); else if (at === 10) bass(t, chord[0] - 12 + key, 0.13, 0.5);
    else if (m.heat > 0.3 && at % 4 === 2 && !m.calm) bass(t, chord[0] - (at === 14 ? 0 : 12) + key, 0.12 * m.heat, 0.22);
    if (!m.calm) {
      if (m.heat > 0.12 && at % 2) tick(t, 0.05 * m.heat, at % 4 === 1 ? -0.35 : 0.35);
      if (m.heat > 0.3 && at % 4 === 0) kick(t, 0.34 * m.heat);
      if (m.heat > 0.6 && (at === 4 || at === 12)) tick(t, 0.1 * m.heat, 0, 1900, 0.13);
    }
    for (const a of accents.splice(0)) {
      if (a === 'rise') [2, 4, 6, 8].forEach((i, j) => glass(t + j * BEAT, note(i) + 12, 0.11, -0.3 + j * 0.2));
      else if (a === 'fall') [7, 4, 2].forEach((i, j) => mallet(t + j * BEAT * 2, note(i), 0.17, 0));
      else if (a === 'dawn') [0, 2, 4, 6, 7].forEach((i, j) => glass(t + j * BEAT, note(i) + 12, 0.08, -0.4 + j * 0.2));
      else if (a === 'build') { mallet(t, note(0) + 12, 0.18, 0); mallet(t + BEAT, note(3) + 12, 0.14, 0); }
      else if (a === 'send') mallet(t, note(4) + 24, 0.08, 0.1);
      else if (a === 'break') { kick(t, 0.3); tick(t, 0.09, 0, 900, 0.14); }
      else if (a === 'win') [0, 2, 4, 5, 7, 9].forEach((i, j) => { glass(t + j * BEAT * 2, note(i) + 12, 0.12, -0.4 + j * 0.16); mallet(t + j * BEAT * 2, note(i), 0.13, 0); });
    }
    tone.frequency.setTargetAtTime(m.calm ? 750 : 5200 + m.heat * 6000, t, 0.25);
  }
  return { step, accent: a => { if (accents.length < 3 && !accents.includes(a)) accents.push(a); }, master };
}

// ---- live player ---------------------------------------------------------------
let ctx = null, eng = null, on = true, n = 0, next = 0;
const mood = { size: 0, heat: 0, day: 0, calm: false };
function pump() {
  if (!ctx || ctx.state !== 'running' || !on) return;
  if (next < ctx.currentTime) next = ctx.currentTime + 0.06;
  while (next < ctx.currentTime + 0.16) { eng.step(n++, next, mood); next += BEAT; }
}
const live = () => { try { ctx.resume()?.catch?.(() => {}); } catch {} };
function wake() { // browsers only allow sound after a tap or key
  if (!on || document.hidden) return;
  if (!ctx) { const A = root.AudioContext || root.webkitAudioContext; if (!A) return; try { ctx = new A(); eng = engine(ctx, Math.random() * 1e9 | 0); setInterval(pump, 40); } catch { ctx = null; return; } }
  if (ctx.state !== 'running') live();
}
function set(v) { on = v; if (on) wake(); else ctx?.suspend(); }
function feed(s, me, { calm = false, dt = 0.016 } = {}) {
  let duels = 0;
  for (const e of s.ev) {
    if (e.k === 'duel') duels += me === null || e.a[0] === me || e.b[0] === me ? 1 : 0.25;
    if (!eng || me === null) continue;
    if (e.k === 'take' && e.o === me) eng.accent('rise'); else if (e.k === 'take' && e.was === me) eng.accent('fall');
    else if (e.k === 'build' && e.o === me) eng.accent('build'); else if (e.k === 'break') eng.accent('break');
  }
  const raid = me !== null && s.structs.some(b => b.o === me && b.capBy >= 0) ? 0.45 : 0;
  mood.pulse = Math.min(1, (mood.pulse || 0) * Math.exp(-dt / 2.4) + duels * 0.09);
  const want = Math.max(raid, mood.pulse); mood.heat += (want - mood.heat) * Math.min(1, dt * (want > mood.heat ? 2 : 0.5));
  mood.size = Math.min(1, s.troops.length / 260); mood.day = s.day; mood.calm = calm;
}
if (root.document) document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); else wake(); });
root.Music = { wake, set, feed, accent: a => eng?.accent(a), engine, BEAT, get state() { return ctx ? ctx.state : 'none'; }, get steps() { return n; }, mood };
})(self);
