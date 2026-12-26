'use strict';
// A score that plays itself. No recordings: every note is synthesised, on one shared beat.
// A march in a minor key: distant drums while it is quiet, low brass as the army grows, then full
// snare, timpani and driving strings as the fighting builds. Each new day changes key, and captures
// and buildings answer in tune with whatever chord is sounding.
(root => {
const BEAT = 60 / 100 / 4;                          // one sixteenth at 100 bpm
const CHORDS = [[50, 57, 62, 65, 69], [46, 53, 58, 62, 65], [43, 50, 58, 62, 67], [45, 52, 57, 61, 64]]; // Dm, Bb, Gm, A
const THEME = [[0, 0, 6], [6, 1, 2], [8, 2, 8], [16, 3, 6], [22, 2, 2], [24, 1, 8]]; // the brass call over two bars: when, which chord note, how long
const MARCH = [1, 0, 0, .35, .8, 0, .35, .35, 1, 0, .35, 0, .8, .35, .5, .5];     // snare, one bar
const KEYS = [0, 5, -2, 3, -4, 1, -5];              // one per weekday
const hz = m => 440 * 2 ** ((m - 69) / 12);
function dice(seed) { return () => { seed = (seed + 0x6D2B79F5) | 0; let t = Math.imul(seed ^ (seed >>> 15), 1 | seed); t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t; return ((t ^ (t >>> 14)) >>> 0) / 4294967296; }; }
const spread = (hits, len) => Array.from({ length: len }, (_, i) => (i * hits) % len < hits); // evenly spaced hits

function engine(ctx, seed = 1) {
  const rnd = dice(seed), node = (k, set, to) => { const n = ctx['create' + k](); for (const p in set) n[p] instanceof AudioParam ? n[p].value = set[p] : n[p] = set[p]; if (to) n.connect(to); return n; };
  const curve = Float32Array.from({ length: 1025 }, (_, i) => { const x = (i / 512 - 1) * 2, y = Math.abs(x); return Math.sign(x) * (y < 0.6 ? y : 0.6 + 0.36 * Math.tanh((y - 0.6) / 0.36)); }); // rounds off peaks
  const master = node('Gain', { gain: 0.7 }, node('WaveShaper', { curve }, ctx.destination)); // the curve spans -2..2, so this is a gain of 1.4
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
  const duck = node('Gain', { gain: 1 }, out(0, 0.6, 0)), soft = node('BiquadFilter', { type: 'lowpass', frequency: 900, Q: 0.4 }, duck);
  const pad = (t, notes, v, d) => { const f = soft;
    notes.forEach((m, i) => [-6, 6].forEach(det => { const g = node('Gain', { gain: 0 }, f), o = node('Oscillator', { type: i ? 'triangle' : 'sine', frequency: hz(m + 12), detune: det }, g);
      g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + d * 0.4); g.gain.setValueAtTime(v, t + d * 0.75); g.gain.linearRampToValueAtTime(0, t + d * 1.3); o.start(t); o.stop(t + d * 1.3 + 0.05); free(o, g); })); };
  const kick = (t, v) => { const o = osc('sine', 110, t, 0.003, v, 0.24, out(0, 0.05, 0)); o.frequency.setValueAtTime(110, t); o.frequency.exponentialRampToValueAtTime(43, t + 0.1); };
  const timp = (t, m, v) => { while (m > 47) m -= 12; const f = hz(m), o = osc('sine', f, t, 0.004, v, 0.75, out(-0.25, 0.5, 0)); o.frequency.setValueAtTime(f * 1.35, t); o.frequency.exponentialRampToValueAtTime(f, t + 0.06); tick(t, v * 0.12, -0.25, 420, 0.06); };
  const snare = (t, v) => { tick(t, v * 3.2, 0.25, 3000, 0.12); tick(t, v * 1.2, 0.25, 6500, 0.07); osc('triangle', 190, t, 0.002, v * 0.6, 0.06, out(0.25, 0.12, 0)); };
  const roll = (t, beats, v) => { for (let i = 0; i < beats * 2; i++) snare(t + i * BEAT / 2, v * (0.25 + 0.75 * i / (beats * 2))); };
  const brass = (t, m, v, d, pan = -0.25) => { const f = node('BiquadFilter', { type: 'lowpass', frequency: 300, Q: 0.7 }, out(pan, 0.5, 0)), g = node('Gain', { gain: 0 }, f), end = t + d + 0.18, o = [-7, 7].map(det => node('Oscillator', { type: 'sawtooth', frequency: hz(m), detune: det }, g));
    f.frequency.setValueAtTime(260, t); f.frequency.linearRampToValueAtTime(900 + v * 14000, t + 0.09); f.frequency.linearRampToValueAtTime(480, end); // opens as it is blown harder
    g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + 0.06); g.gain.linearRampToValueAtTime(v * 0.75, t + d); g.gain.linearRampToValueAtTime(0, end); for (const x of o) { x.start(t); x.stop(end + 0.02); } free(o[0], o[1], g, f); };
  const bow = node('BiquadFilter', { type: 'lowpass', frequency: 1900, Q: 0.5 }, out(0.25, 0.3, 0)), chug = (t, m, v) => osc('sawtooth', hz(m), t, 0.008, v, 0.13, bow, 5);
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
  const accents = []; let open = 0, solo = 0; // steps until which the sound stays bright, or the march makes way
  const each = (list, f) => list.forEach(f);
  const ANSWER = {
    rise(t, n, note, root) { each([0, 1, 2], (i, j) => brass(t + j * BEAT, note(i) + 12, 0.07, (j === 2 ? 5 : 0.8) * BEAT)); timp(t + 2 * BEAT, root, 0.3); each([2, 4, 6, 8], (i, j) => glass(t + j * BEAT, note(i) + 12, 0.06, -0.3 + j * 0.2)); },
    fall(t, n, note, root) { open = n + 28; each([2, 1, 0], (i, j) => { brass(t + j * BEAT * 3, note(i), 0.085, BEAT * (j === 2 ? 8 : 2.6), 0); timp(t + j * BEAT * 3, root, 0.28); }); },
    dawn(t, n, note) { roll(t, 4, 0.05); each([0, 2, 4, 6, 7], (i, j) => glass(t + j * BEAT, note(i) + 12, 0.08, -0.4 + j * 0.2)); },
    build(t, n, note) { mallet(t, note(0) + 12, 0.18, 0); mallet(t + BEAT, note(3) + 12, 0.14, 0); },
    send(t, n, note) { mallet(t, note(4) + 24, 0.08, 0.1); },
    break(t, n, note, root) { kick(t, 0.34); timp(t, root, 0.3); tick(t, 0.09, 0, 900, 0.14); },
    drop(t, n, note) { roll(t, 3, 0.05); each([4, 3, 2, 1], (i, j) => glass(t + j * 2 * BEAT, note(i) + 24, 0.05, -0.4 + j * 0.25)); }, // floating down
    open(t, n, note, root) { timp(t, root, 0.26); each([0, 2, 4], (i, j) => brass(t + j * BEAT, note(i) + 12, 0.06, (j === 2 ? 4 : 0.8) * BEAT)); },
    boom(t, n, note, root) { kick(t, 0.5); kick(t + BEAT / 2, 0.3); timp(t, root - 12, 0.42); tick(t, 0.22, 0, 260, 0.5); tick(t, 0.12, 0, 900, 0.22); },
    base(t, n, note, root) { each([0, 1, 2], j => { timp(t + j * BEAT, j === 2 ? root - 12 : root, 0.2 + j * 0.11); }); kick(t + 2 * BEAT, 0.42); tick(t + 2 * BEAT, 0.13, 0.1, 5200, 0.9); }, // three drums and a cymbal
    out(t, n, note, root) { open = n + 20; roll(t, 2, 0.08); each([0, 2, 5], (at, j) => { kick(t + at * BEAT, 0.45); timp(t + at * BEAT, root - (j === 2 ? 12 : 0), 0.4); }); each([0, 1, 2], (i, j) => brass(t + 2 * BEAT, note(i), 0.08, 8 * BEAT, j * 0.25 - 0.25)); tick(t + 2 * BEAT, 0.15, 0, 4800, 1.3); },
    crown(t, n, note, root) { each([0, 2, 4, 5], (i, j) => brass(t + [0, 1.5, 2, 4][j] * BEAT, note(i) + 12, 0.055, (j === 3 ? 5 : 1) * BEAT, 0.25)); timp(t + 4 * BEAT, root, 0.28); },
    stand(t, n, note, root) { open = n + 24; each([0, 1, 2, 3], j => timp(t + j * 2 * BEAT, root, 0.2 + j * 0.06)); roll(t, 8, 0.07); each([0, 2], (i, j) => brass(t + 8 * BEAT, note(i), 0.085, 6 * BEAT, j * 0.5 - 0.25)); kick(t + 8 * BEAT, 0.4); },
    win(t, n) { // a fanfare, and at last a major chord
      const d = 50 + key; open = solo = n + 24; duck.gain.setTargetAtTime(0, t, 0.03); duck.gain.setTargetAtTime(1, t + 22 * BEAT, 0.6); roll(t + 4 * BEAT, 8, 0.06);
      each([[0, 0, -5, 1.6], [2, 4, 0, 0.8], [3, 7, 4, 0.8], [4, 12, 7, 14]], ([at, hi, lo, long]) => { brass(t + at * BEAT, d + hi, 0.09, long * BEAT, -0.25); brass(t + at * BEAT, d + lo, 0.06, long * BEAT, 0.25); timp(t + at * BEAT, d, 0.3); });
      each([0, 4, 7, 12, 16], (i, j) => glass(t + (5 + j) * BEAT, d + 12 + i, 0.09, -0.4 + j * 0.2)); },
  };
  function step(n, t, m) { // m: {size 0..1, heat 0..1, day, calm, demo}
    const at = n % 16, bar = Math.floor(n / 16), chord = CHORDS[Math.floor(bar / 2) % 4];
    if (n % 128 === 0) write(m.size);
    if (n % 32 === 0) { key = KEYS[m.day % 7]; pad(t, chord.slice(1).map(x => x + key), 0.028, 32 * BEAT); }
    const note = i => chord[i % 5] + 12 * Math.floor(i / 5) + key, lift = m.calm ? 0.45 : 1;
    const hot = m.calm ? 0 : m.heat, force = m.calm ? 0 : Math.min(1, 0.2 + m.size * 0.45 + hot * 0.7), root = chord[0] + key; // how much of the army is playing
    if (n >= solo) {
      if (tune[at] !== null) mallet(t, note(tune[at]) + 12, (at % 4 ? 0.08 : 0.12) * lift * (1 - hot * 0.35), at % 2 ? 0.28 : -0.22);
      const h = high[n % 12]; if (h !== null && bar % 4 > 1) glass(t, note(h) + 12, 0.032 * lift, 0.5 * Math.sin(n * 0.7));
      if (at === 0) bass(t, root - 12, 0.22 - 0.08 * hot, 1.1); else if (at === 10) bass(t, root - 12, 0.12, 0.5);
      if (!m.calm) {
        if (at === 0 || at === 8) timp(t, at ? root + 7 : root, 0.1 + 0.12 * force); // left, right
        if (hot > 0.45 && (at === 6 || at === 14)) timp(t, root, 0.14 * hot);
        const s = MARCH[at] * (0.012 + 0.075 * force); if (s && (force > 0.35 || at % 4 === 0)) snare(t, s);
        if (hot > 0.3 && bar % 4 === 3 && at === 8) roll(t, 8, 0.07 * hot); // into the next phrase
        if (force > 0.4 && (hot > 0.5 || !(bar & 2))) for (const [when, i, long] of THEME) if (when === n % 32) { const v = 0.045 + 0.055 * force; brass(t, note(i), v, long * BEAT * 0.85); if (hot > 0.35) brass(t, note(i) - 12, v * 0.9, long * BEAT * 0.85, 0.25); }
        if (hot > 0.15 && at % 2 === 0) chug(t, at % 8 === 6 ? root + 7 : root, (at % 4 ? 0.05 : 0.08) * hot);
        if (hot > 0.3 && at % 4 === 0) kick(t, 0.2 * hot);
      }
    }
    for (const a of accents.splice(0)) ANSWER[a]?.(t, n, note, root);
    tone.frequency.setTargetAtTime(m.calm && n >= open ? 750 : 5200 + m.heat * 6000, t, 0.25);
  }
  const TOUCH = { // immediate, dry and short
    gather: (t, k) => osc('sine', hz(62 + key + [0, 3, 5, 7, 10][k % 5] + 12 * Math.min(2, Math.floor(k / 5))), t, 0.002, 0.07, 0.07, out(0, 0.05, 0)),
    send: t => { const o = osc('triangle', 300, t, 0.004, 0.13, 0.13, out(0, 0.1, 0)); o.frequency.setValueAtTime(260, t); o.frequency.exponentialRampToValueAtTime(620, t + 0.1); tick(t, 0.08, 0, 2200, 0.09); },
    place: t => { const o = osc('sine', 170, t, 0.002, 0.34, 0.14, out(0, 0.1, 0)); o.frequency.setValueAtTime(190, t); o.frequency.exponentialRampToValueAtTime(70, t + 0.08); tick(t, 0.16, 0, 1500, 0.05); },
    button: t => tick(t, 0.13, 0, 2600, 0.03),
    no: t => osc('triangle', 150, t, 0.003, 0.12, 0.09, out(0, 0, 0)),
    dice: (t, k) => { tick(t, 0.05, 0.25, 3400 + (k % 5) * 420, 0.025); tick(t + 0.035, 0.035, 0.25, 4200 - (k % 3) * 500, 0.02); },
  };
  return { step, touch: (name, k = 0) => TOUCH[name]?.(ctx.currentTime + 0.002, k), accent: a => { if (accents.length < 4 && !accents.includes(a)) accents.push(a); }, master };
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
  try { navigator.audioSession.type = 'playback'; } catch {} // without this an iPhone on silent plays nothing
  if (!ctx) { const A = root.AudioContext || root.webkitAudioContext; if (!A) return; try { ctx = new A(); eng = engine(ctx, Math.random() * 1e9 | 0); setInterval(pump, 40); } catch { ctx = null; return; } }
  if (ctx.state !== 'running') live();
}
function set(v) { on = v; if (on) wake(); else { ctx?.suspend(); try { navigator.audioSession.type = 'auto'; } catch {} } }
function feed(s, me, { calm = false, dt = 0.016 } = {}) {
  let duels = 0, mine = 0;
  for (const e of s.ev) {
    if (e.k === 'duel') duels += me === null || e.a[0] === me || e.b[0] === me ? 1 : 0.25; if (e.k === 'duel' && me !== null && (e.a[0] === me || e.b[0] === me)) mine++;
    if (!eng || me === null) continue;
    if (e.k === 'drop' || e.k === 'boom' || e.k === 'out') eng.accent(e.k); else if (e.k === 'open') { if (e.o === me) eng.accent('open'); }
    if (e.k === 'crown' && e.o >= 0) eng.accent('crown'); if (e.k === 'stand' && e.on && e.o === me) eng.accent('stand');
    if (e.k === 'take' && e.b === 'base') eng.accent('base');
    if (e.k === 'take' && e.o === me) eng.accent('rise'); else if (e.k === 'take' && e.was === me) eng.accent('fall');
    else if (e.k === 'build' && e.o === me) eng.accent('build'); else if (e.k === 'break') eng.accent('break');
  }
  if (mine && eng && on && ctx.state === 'running') for (let i = 0; i < Math.min(3, mine); i++) eng.touch('dice', n + i);
  const raid = me !== null && s.structs.some(b => b.o === me && b.capBy >= 0) ? 0.45 : 0;
  mood.pulse = Math.min(1, (mood.pulse || 0) * Math.exp(-dt / 2.4) + duels * 0.09);
  const want = Math.max(raid, mood.pulse); mood.heat += (want - mood.heat) * Math.min(1, dt * (want > mood.heat ? 2 : 0.5));
  mood.size = Math.min(1, s.troops.length / 260); mood.day = s.day; mood.calm = calm;
}
if (root.document) document.addEventListener('visibilitychange', () => { if (document.hidden) ctx?.suspend(); else if (ctx) wake(); }); // never the first start: that needs a tap
root.Music = { wake, set, feed, accent: a => eng?.accent(a), touch: (a, k) => { if (on && ctx?.state === 'running') eng.touch(a, k); }, engine, BEAT, get state() { return ctx ? ctx.state : 'none'; }, get steps() { return n; }, mood };
})(self);
globalThis.build?.('7ee562e4'); // written by test/stamp.js
