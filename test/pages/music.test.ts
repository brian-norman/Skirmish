// @ts-nocheck
// Renders the score offline and measures it: whole scenes, then every piece quiet and loud, then every single sound by itself.
// To listen to what it renders:  WAV=/tmp/wavs npx playwright test music
import fs from 'node:fs';
import path from 'node:path';
import { expect, test as base } from '../support/game-page.ts';

const WAV = process.env.WAV;
const SOURCES = path.join(import.meta.dirname, '../../src');
// Rendering uses more than one core for each piece.
const LANES = 3;

// In the page. m: the state of the war, as music.ts wants it, or `sound` for one by itself, or `only` for an accent. S: seconds
function installMeasure() {
  self.measure = async (m, S = 30, wav = false) => {
    const R = 44100;
    const c = new OfflineAudioContext(2, S * R, R);
    const e = Music.engine(c, 11);
    const t0 = performance.now();
    const all = e.names.accent;
    const heard = new Set();
    let n = 0;
    let t = 0.05;
    let k = 0;
    const fill = (to) => {
      while (t < Math.min(to, S - 1)) {
        if (m.accents && n % 24 === 0) e.accent(all[k++ % all.length], m.detail);
        if (m.only && n === (m.at || 64)) e.accent(m.only, m.detail);
        if (m.days) m.day = Math.floor(t / m.days);
        t += e.step(n++, t, m);
        heard.add(e.song);
      }
    };
    if (m.sound) {
      e[m.sound[0]](m.sound[1], m.sound[0] === 'fx' ? { k: m.sound[1] === 'falling' ? 1.9 : 3 } : 3);
    } else {
      fill(1.2);
      for (let i = 1; i < S; i++) {
        c.suspend(i).then(() => {
          fill(i + 1.2);
          c.resume();
        });
      }
    } // written a second ahead, as in the live game
    const a = await c.startRendering();
    const L = a.getChannelData(0);
    const Q = a.getChannelData(1);
    if (m.alone) {
      const q = await (self.floor ||= measure({ ...m, only: '', alone: false, keep: true }, S));
      for (let i = 0; i < L.length; i++) {
        L[i] -= q.L[i];
        Q[i] -= q.Q[i];
      }
    }
    let peak = 0;
    let sq = 0;
    let dc = 0;
    let bad = 0;
    let clip = 0;
    let diff = 0;
    let loud = 0;
    for (let i = 0; i < L.length; i++) {
      const v = L[i];
      const w = Q[i];
      if (!isFinite(v + w)) bad++;
      peak = Math.max(peak, Math.abs(v), Math.abs(w));
      clip += Math.abs(v) > 0.99;
      sq += (v * v + w * w) / 2;
      dc += v;
      diff += (v - w) ** 2;
    }
    let gap = 0;
    let run = 0;
    const win = 4410;
    for (let i = 0; i + win < L.length - (m.sound ? 0 : R); i += win) {
      let s = 0;
      for (let j = i; j < i + win; j++) s += L[j] ** 2 + Q[j] ** 2;
      s = Math.sqrt(s / win / 2);
      loud = Math.max(loud, s);
      s < 0.0015 ? (gap = Math.max(gap, ++run)) : (run = 0);
    }
    let bin = '';
    if (wav) {
      const pcm = new Int16Array(L.length * 2);
      for (let i = 0; i < L.length; i++) {
        pcm[2 * i] = L[i] * 32767;
        pcm[2 * i + 1] = Q[i] * 32767;
      }
      const u = new Uint8Array(pcm.buffer);
      for (let i = 0; i < u.length; i += 32768) bin += String.fromCharCode(...u.subarray(i, i + 32768));
    }
    if (m.keep) return { L, Q };
    const dB = (v) => 20 * Math.log10(v || 1e-9);
    return {
      peak,
      rms: dB(Math.sqrt(sq / L.length)),
      loudest: dB(loud),
      dc: dc / L.length,
      bad,
      clip,
      width: Math.sqrt(diff / L.length),
      gap: gap / 10,
      ms: performance.now() - t0,
      songs: [...heard].join(' '),
      pcm: btoa(bin),
    };
  };
}

// pcm: the samples, as text
function saveWav(name, pcm) {
  const d = Buffer.from(pcm, 'base64');
  const h = Buffer.alloc(44);
  h.write('RIFF', 0);
  h.writeUInt32LE(36 + d.length, 4);
  h.write('WAVEfmt ', 8);
  h.writeUInt32LE(16, 16);
  h.writeUInt16LE(1, 20);
  h.writeUInt16LE(2, 22);
  h.writeUInt32LE(44100, 24);
  h.writeUInt32LE(176400, 28);
  h.writeUInt16LE(4, 32);
  h.writeUInt16LE(16, 34);
  h.write('data', 36);
  h.writeUInt32LE(d.length, 40);
  fs.writeFileSync(path.join(WAV, `${name}.wav`), Buffer.concat([h, d]));
}

// A page that can measure. Every reading of a piece is checked and written into the report.
const test = base.extend({
  music: async ({ browser, site }, use, testInfo) => {
    const p = await browser.newPage();
    const errors = [];
    p.on('pageerror', (e) => errors.push(e.message));
    await p.goto(site);
    await p.evaluate(installMeasure);
    const lines = [];
    const show = async (name, m, S) => {
      const r = await p.evaluate(([m, S, w]) => measure(m, S, w), [m, S, !!WAV]);
      const line = `${name.padEnd(15)} peak ${r.peak.toFixed(2)} | loudness ${r.rms.toFixed(1)} dB | clipped ${r.clip} | bad ${r.bad} | dc ${r.dc.toFixed(4)} | stereo ${r.width.toFixed(3)} | longest silence ${r.gap}s | ${S}s rendered in ${r.ms | 0}ms | ${r.songs}`;
      lines.push(line);
      expect
        .soft(r.bad || r.clip || r.peak < 0.05 || r.gap > 2, `not broken, clipped or silent: ${line}`)
        .toBeFalsy();
      if (WAV) saveWav(name, r.pcm);
      return r;
    };
    await use({ p, show, note: (line) => lines.push(line) });
    expect.soft(errors, 'no script errors').toEqual([]);
    if (lines.length) await testInfo.attach('readings', { body: lines.join('\n') });
    await p.close();
  },
});

// Several at a time, on the one page
async function lanes(list, f) {
  const q = [...list];
  const lane = async () => {
    while (q.length) await f(q.shift());
  };
  await Promise.all(Array.from({ length: LANES }, lane));
}

const SCENES = {
  quiet: { size: 0.15, heat: 0, day: 0 },
  busy: { size: 0.7, heat: 0.35, day: 2, march: 0.6, water: 1 },
  battle: { size: 1, heat: 1, day: 4, accents: true },
  'end of war': { size: 0.8, heat: 0.6, day: 3, calm: true, only: 'win' },
  defeat: { size: 0.8, heat: 0.6, day: 3, calm: true, only: 'lose' },
  paused: { size: 0.5, heat: 0.5, day: 1, calm: true },
  'night in woods': { size: 0.3, heat: 0, day: 1, night: 1, wood: 1 },
};

test('whole scenes', async ({ music }) => {
  for (const [name, m] of Object.entries(SCENES)) await music.show(name, m, 30);
});

test('a week has several pieces', async ({ music }) => {
  const w = await music.show('a week', { size: 0.5, heat: 0.2, days: 22 }, 154);
  expect(new Set(w.songs.split(' ')).size, `pieces in a week: ${w.songs}`).toBeGreaterThanOrEqual(5);
});

test('every piece, quiet and loud', async ({ music }) => {
  const songs = await music.p.evaluate(() => Object.keys(Songs.SONGS));
  const loud = {};
  await lanes(songs, async (song) => {
    await music.show(`${song}, quiet`, { size: 0.2, heat: 0, day: 0, song }, 24);
    const r = await music.show(`${song}, loud`, { size: 0.9, heat: 0.7, day: 0, song }, 24);
    loud[song] = r.rms;
  });
  const all = Object.values(loud);
  expect(
    Math.max(...all) - Math.min(...all),
    `no piece is much louder than the others: ${JSON.stringify(loud)}`,
  ).toBeLessThanOrEqual(5);
});

const namesOf = (p) => p.evaluate(() => Music.engine(new OfflineAudioContext(2, 100, 44100), 1).names);

test('every sound by itself', async ({ music: { p, note } }) => {
  const names = await namesOf(p);
  const list = { touch: [], fx: [], accent: [] };
  const sounds = Object.entries(names).flatMap(([how, ns]) => ns.map((n) => [how, n]));
  await lanes([...sounds, ['accent', 'open', 'siege']], async ([how, n, detail]) => {
    // an accent rides on the music, so judge it by what it adds
    const r = await p.evaluate(
      (m) => measure(m, m.only ? 8 : 3),
      how === 'accent'
        ? {
            size: 0.3,
            heat: 0,
            day: 0,
            air: 0,
            calm: true,
            alone: true,
            only: n,
            at: 8,
            detail: detail ? detail : n === 'open' ? 'turncoat' : 5,
          }
        : { sound: [how, n] },
    );
    list[how].push(`${n} ${r.loudest.toFixed(0)}`);
    expect.soft(r.bad || r.clip, `${how} ${n}: not broken or clipped`).toBeFalsy();
    expect.soft(r.loudest, `${how} ${n}: loud enough to hear, in dB`).toBeGreaterThanOrEqual(-62);
  });
  for (const how in list) note(`loudest tenth of a second, dB, ${how}: ${list[how].sort().join(', ')}`);
});

// The game keeps no list of the sounds it asks for, so they are looked up in its sources, wherever in src/ they are.
function soundsAskedFor() {
  const files = fs.readdirSync(SOURCES, { recursive: true }).filter((name) => name.endsWith('.ts'));
  const text = files.map((name) => fs.readFileSync(path.join(SOURCES, name), 'utf8')).join('\n');
  const ask = /(?:Music\.(?:touch|accent)\(|play(?:Touch|Accent)\(|hear\(\s*frame,\s*)'([a-z]+)'/g;
  return [...text.matchAll(ask)].map((match) => match[1]);
}

test('every sound the game asks for exists', async ({ music }) => {
  const known = Object.values(await namesOf(music.p)).flat();
  const asked = soundsAskedFor();
  expect(asked.length, 'places that ask for a sound').toBeGreaterThan(50);
  expect(
    asked.filter((name) => !known.includes(name)),
    'asked for, but not a sound',
  ).toEqual([]);
});
