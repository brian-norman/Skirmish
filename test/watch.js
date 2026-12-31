// What a screen that watches shows and says, without a browser. node test/watch.js
const at = '../public/', Sim = require(at + 'sim.js'), AI = require(at + 'ai.js'), Director = require(at + 'director.js'), Booth = require(at + 'booth.js'), { CAST } = require(at + 'campaign.js');
const ok = (n, v) => { console.log(v ? 'ok  ' : 'FAIL', 'watch:', n); if (!v) process.exitCode = 1; }, STEP = 1 / 30, W = 1280, H = 720;

// ---- the camera ------------------------------------------------------------------
// The same war twice, one of them watched: they must stay alike. And whatever matters has to be on the screen before it happens.
const kinds = new Map(); let alike = true, moved = 0, worst = 0, hid = true, lurked = 0; const big = { out: [], take: [] };
for (const [players, seed] of [[4, 1], [4, 2], [6, 3], [6, 4]]) {
  const make = () => Sim.create({ players, seed, human: false }), a = make(), b = make(), D = Director.create(), cam = { x: 0, y: 0, z: 1 }, seen = [];
  for (let i = 0; i < 30 * 330 && b.over === null; i++) {
    for (const s of i < 30 * 60 ? [a, b] : [b]) { Sim.step(s, STEP); AI.step(s, STEP, 'normal'); }
    if (i < 30 * 60) { a.ev.length = 0; if (i % 30 === 0 && Sim.mark(a) !== Sim.mark(b)) alike = false; }
    const over = (x, y) => Math.abs(x - cam.x) * cam.z < W / 2 && Math.abs(y - cam.y) * cam.z < H / 2; seen.push([b.t, cam.x, cam.y, cam.z]);
    for (const e of b.ev) if (e.k === 'out' || e.k === 'take' && e.b === 'base' && e.was >= 0) big[e.k].push(seen.filter(q => b.t - q[0] < 2 && Math.abs(e.x - q[1]) * q[3] < W / 2 && Math.abs(e.y - q[2]) * q[3] < H / 2).length > 50); // for nearly all of the last two seconds
    const before = i % 30 ? null : Sim.mark(b), t = performance.now(); Director.direct(D, b, cam, { W, H, top: 64, foot: 90, now: i * STEP, dt: STEP, level: 'normal', secret: true, ms: 50 }); worst += performance.now() - t; moved++; if (before !== null && Sim.mark(b) !== before) alike = false;
    if (i % 450 === 0) for (const id of Director.lurkers(b)) { const q = b.troops.find(q => q.id === id); lurked++; if (!b.players.every(p => p.team === q.o || !p.alive || Sim.hidden(b, q, p.id))) hid = false; }
    for (const x of D.beats) { if (!kinds.has(x.k)) kinds.set(x.k, x); for (const k of ['a', 'b']) if (x[k] !== undefined && !(x[k] >= -1 && x[k] < players)) ok(`${x.k} names nobody: ${x[k]}`, false); } D.beats.length = 0; b.ev.length = 0;
  }
}
const share = l => Math.round(100 * l.filter(Boolean).length / l.length);
ok('looking ahead changes nothing in the war', alike); ok(`${share(big.out)}% of ${big.out.length} players who fell were in the picture two seconds before`, big.out.length > 4 && share(big.out) >= 80); ok(`and ${share(big.take)}% of ${big.take.length} bases that did`, big.take.length > 3 && share(big.take) >= 70);
ok(`whom the screen hides (${lurked} looks), no rival can see either`, hid && lurked > 0); ok(`it takes ${(worst / moved).toFixed(2)} ms a frame`, worst / moved < 6);

// ---- the commentators --------------------------------------------------------------
const { LINES } = Booth, own = ['hello', 'lead', 'quiet', 'fallen', 'echo'], all = Object.keys(LINES.duchess); // own: what the page and the booth add themselves
ok('every character of the campaign is there', Object.keys(LINES).sort().join() === Object.keys(CAST).sort().join()); ok('and has something to say to everything', Object.values(LINES).every(l => all.every(k => l[k]?.length)) && [...kinds.keys()].every(k => all.includes(k)));
const has = { ...Object.fromEntries([...kinds].map(([k, x]) => [k, ['a', 'b', 'n'].filter(q => x[q] !== undefined).join('')])), hello: '', hi: '', lead: 'an', quiet: '', fallen: 'b', echo: '' }, each = Object.values(LINES).flatMap(l => Object.entries(l).flatMap(([k, t]) => t.map(x => [k, x])));
const wrong = each.filter(([k, x]) => k in has && [...x.matchAll(/\{(\w+)\}/g)].some(m => !has[k].includes(m[1]))), long = each.filter(([, x]) => x.split(' ').length > 12); ok(`no line asks for what nobody knows ${wrong.join(' | ')}`, !wrong.length); ok(`${each.length} lines, none too long to read ${long.join(' | ')}`, !long.length); ok('nobody says the same twice', new Set(each.map(x => x[1])).size === each.length);
let n = 7; const B = new Booth(i => 'Player' + i, () => (n = n * 16807 % 2147483647) / 2147483647), said = [], first = [...B.on]; let last = null, short = 9, gap = 0, quiet = 0;
B.hear({ k: 'hello', p: 6 }, 0); for (let t = 0; t < 240; t += 0.1) { if (Math.abs(t - 100) < 0.05) B.hear({ k: 'hi', p: 4 }, t); if (Math.abs(t - 150) < 0.05) { B.hear({ k: 'post', p: 3, a: 0, b: 1 }, t); B.hear({ k: 'out', p: 10, a: 0, b: 1 }, t); } const L = B.tick(t, { a: 2, n: 31 }); if (L !== last) { if (L) said.push(L); last = L; } quiet = L ? 0 : quiet + 0.1; gap = Math.max(gap, quiet); }
for (const [i, L] of said.entries()) if (said[i + 1] && said[i + 1].p < L.p + 3) short = Math.min(short, said[i + 1].from - L.from); ok(`${said.length} lines in four quiet minutes, never silent for more than ${gap.toFixed(0)} s`, gap < 9 && said.length > 15); ok('and each stays long enough to be read', short >= 2.6); const again = said.filter((L, i) => said.slice(0, i).some(q => q.text === L.text && L.from - q.from < 60)); ok(`no line comes back within a minute ${again.map(L => L.from.toFixed(0) + ' ' + L.text).join(' | ')}`, !again.length);
ok('one of them makes way for somebody new at dawn', B.on.filter(x => first.includes(x)).length === 1); const fall = said.find(L => L.k === 'out'); ok('what matters most is said first, with the names apart: ' + fall?.text, fall && fall.from < 153 && fall.parts.some(x => x.o === 1 && x.name === 'Player1') && !said.some(L => L.k === 'post'));
