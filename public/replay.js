'use strict';
// Watching an online war again. Net.tape holds how it began and every command with its turn, and the same simulation makes the same
// war of them. Going back starts from a copy kept on the way (one for every KEEP turns) and runs ahead from there.
(root => {
const STEP = 1 / 30, KEEP = 450;
function open(tape) {
  const { go, log, turns } = tape, kept = []; let s = root.Net.world(go), at = 0, sub = 0, next = 0, target = null;
  const over = () => s.over !== null || !sub && at >= turns;
  function tick() {
    if (!sub) { if (at % KEEP === 0) kept[at / KEEP] ||= JSON.stringify({ ...s, ev: [] }); at++; while (log[next]?.[0] <= at) root.Net.obey(s, log[next++]); }
    sub = (sub + 1) % root.Net.STEPS; root.Net.tick(s, STEP, go.level);
  }
  return { get s() { return s; }, get at() { return at; }, get over() { return over(); }, get target() { return target; }, turns, seat: tape.seat, level: go.level, names: go.seats.map(x => x[2]),
    // One step of the war. The wait for everyone's morning choice is left out.
    step() { if (over()) return; do tick(); while (s.hold > 0 && !over()); },
    // Go to a turn. It takes a while, so `run` does as much as fits in some milliseconds and is called until target is null.
    seek(turn) {
      target = Math.max(0, Math.min(turns, Math.round(turn))); let k = Math.floor(target / KEEP); while (!kept[k] && k > 0) k--;
      if (kept[k] && (target < at || k * KEEP > at)) { s = JSON.parse(kept[k]); at = k * KEEP; sub = 0; next = log.findIndex(h => h[0] > at); if (next < 0) next = log.length; }
    },
    run(ms) { const until = performance.now() + ms; while (at < target && !over()) { tick(); s.ev.length = 0; if (performance.now() > until) return; } target = null; },
  };
}
root.Replay = { open };
})(self);
