// Renders the score offline and measures it. node test/music.js [wav dir]
// First whole scenes, then every piece quiet and loud, then every single sound by itself.
import { chromium } from 'playwright';
import fs from 'node:fs';
import serve from './serve.js';

const dir = process.argv[2];
const bad = (n, why) => {
  console.log('FAIL', n, why);
  process.exitCode = 1;
};
(async () => {
  const srv = await serve();
  const b = await chromium.launch();
  const p = await b.newPage();
  p.on('pageerror', (e) => bad('page', e.message));
  await p.goto(`http://localhost:${srv.address().port}/`);
  await p.evaluate(() => {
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
  });
  const save = (name, r) => {
    if (!dir) return;
    const d = Buffer.from(r.pcm, 'base64');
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
    fs.writeFileSync(`${dir}/${name}.wav`, Buffer.concat([h, d]));
  };
  const show = async (name, m, S) => {
    const r = await p.evaluate(([m, S, w]) => measure(m, S, w), [m, S, !!dir]);
    console.log(
      name.padEnd(15),
      `peak ${r.peak.toFixed(2)} | loudness ${r.rms.toFixed(1)} dB | clipped ${r.clip} | bad ${r.bad} | dc ${r.dc.toFixed(4)} | stereo ${r.width.toFixed(3)} | longest silence ${r.gap}s | ${S}s rendered in ${r.ms | 0}ms | ${r.songs}`,
    );
    if (r.bad || r.clip || r.peak < 0.05 || r.gap > 2) bad(name, 'broken, clipped or silent');
    save(name, r);
    return r;
  };
  for (const [name, m] of Object.entries({
    quiet: { size: 0.15, heat: 0, day: 0 },
    busy: { size: 0.7, heat: 0.35, day: 2, march: 0.6, water: 1 },
    battle: { size: 1, heat: 1, day: 4, accents: true },
    'end of war': { size: 0.8, heat: 0.6, day: 3, calm: true, only: 'win' },
    defeat: { size: 0.8, heat: 0.6, day: 3, calm: true, only: 'lose' },
    paused: { size: 0.5, heat: 0.5, day: 1, calm: true },
    'night in woods': { size: 0.3, heat: 0, day: 1, night: 1, wood: 1 },
  })) {
    await show(name, m, 30);
  }
  // The rest three at a time
  const lanes = async (list, f) => {
    const q = [...list];
    await Promise.all(
      [0, 1, 2].map(async () => {
        while (q.length) await f(q.shift());
      }),
    );
  };
  const songs = await p.evaluate(() => Object.keys(Songs.SONGS));
  const loud = {};
  const names = await p.evaluate(() => Music.engine(new OfflineAudioContext(2, 100, 44100), 1).names);
  const list = { touch: [], fx: [], accent: [] };
  await lanes(
    [
      'a week',
      ...songs.flatMap((s) => [
        [s, 'quiet'],
        [s, 'loud'],
      ]),
    ],
    async (j) => {
      if (j === 'a week') {
        const w = await show(j, { size: 0.5, heat: 0.2, days: 22 }, 154);
        if (new Set(w.songs.split(' ')).size < 5) bad(j, 'needs more pieces than ' + w.songs);
        return;
      }
      const [s, how] = j;
      const r = await show(
        j.join(', '),
        how === 'quiet' ? { size: 0.2, heat: 0, day: 0, song: s } : { size: 0.9, heat: 0.7, day: 0, song: s },
        24,
      );
      if (how === 'loud') loud[s] = r.rms;
    },
  );
  if (Math.max(...Object.values(loud)) - Math.min(...Object.values(loud)) > 5) {
    bad('pieces', 'some are much louder than others: ' + JSON.stringify(loud));
  }
  await lanes(
    Object.entries(names)
      .flatMap(([how, ns]) => ns.map((n) => [how, n]))
      .concat([['accent', 'open', 'siege']]),
    async ([how, n, detail]) => {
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
      if (r.bad || r.clip || r.loudest < -62) {
        bad(n, `broken, clipped or too quiet to hear, ${r.loudest.toFixed(1)} dB`);
      }
    },
  );
  for (const how in list) console.log(`loudest tenth of a second, dB, ${how}:`, list[how].sort().join(', '));
  // Every name the game asks for must exist
  const src = ['main.ts', 'music.ts']
    .map((f) => fs.readFileSync(`${import.meta.dirname}/../src/${f}`, 'utf8'))
    .join('\n');
  const known = new Set(Object.values(names).flat());
  let asked = 0;
  for (const [, n] of src.matchAll(
    /(?:Music\.(?:touch|accent)\(|play\('(?:touch|accent|fx)', |noise\()'([a-z]+)'/g,
  )) {
    asked++;
    if (!known.has(n)) bad(n, 'is not a sound');
  }
  console.log(
    process.exitCode ? 'FAIL' : 'ok  ',
    `${Object.values(names).flat().length} sounds, asked for in ${asked} places`,
  );
  await b.close();
  srv.close();
})();
