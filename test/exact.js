// The simulation must be repeatable to the last bit. node test/exact.js
const Sim = require('../public/sim.js'), AI = require('../public/ai.js'); let e = 0;
for (let i = 0; i < 2e5; i++) { const x = (Math.random() - .5) * 60, y = (Math.random() - .5) * 60; e = Math.max(e, Math.abs(Sim.sin(x) - Math.sin(x)), Math.abs(Sim.cos(x) - Math.cos(x)), Math.abs(Sim.atan2(y, x) - Math.atan2(y, x))); }
console.log('own sin/cos/atan2 largest error', e); if (e > 1e-7) process.exitCode = 1;
const ids = [3, 900, 17, 18, 4021]; if (Sim.unpack(Sim.pack(ids)).join() !== [...ids].sort((a, b) => a - b).join()) { console.log('FAIL pack'); process.exitCode = 1; }
const s = Sim.create({ players: 3, seed: 5, human: false }), before = Sim.mark(s);
for (const c of [null, 5, [], ['go', NaN, 1, '*'], ['go', '1', 2, '*'], ['put', 'base', 500, 500], ['put', '__proto__', 1, 1], ['wall', [[0, 0, 900, 900]]], ['wall', 'x'], ['pick', 7], ['go', 1, 1, { a: 1 }], ['zap']]) Sim.apply(s, 0, c); Sim.apply(s, 99, ['go', 1, 1, '*']);
console.log(Sim.mark(s) === before ? 'ok   bad commands change nothing' : (process.exitCode = 1, 'FAIL bad command got through'));
for (const [x, y] of [[-1, 300], [300, -1], [s.w + 1, 300], [300, s.h + 1]]) Sim.apply(s, 0, ['go', x, y, '*']);
console.log(s.troops.some(t => t.moving) ? (process.exitCode = 1, 'FAIL troops sent off the map') : 'ok   nobody can be sent off the map');
