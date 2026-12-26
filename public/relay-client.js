'use strict';
// The browser's side of worker/relay.mjs: join a room, share a small state, see everyone else's.
(root => {
const GAP = 60, now = () => performance.now();
const secret = Array.from(crypto.getRandomValues(new Uint8Array(20)), b => (b % 36).toString(36)).join('');
let cur = null, cut = false; const conn = new Set(), stats = { max: 0, sent: 0, got: 0, over: 0 };
const base = () => location.origin.replace(/^http/, 'ws') + '/relay/';

class Room {
  constructor(code) { this.code = code; this.mine = {}; this.me = null; this.all = new Map(); this.fns = []; this.up = false; this.tries = 0; this.last = 0; }
  dial(first) {
    if (this.closed || cut) return; const ws = this.ws = new WebSocket(base() + this.code); let settled = false;
    const fail = why => { if (this.ws !== ws) return; this.ws = null; clearInterval(this.beat); this.set(false); try { ws.close(); } catch {} if (first && !settled) { settled = true; this.closed = true; return first(new Error(why)); } if (why === 'full' || why === 'moved') return this.end(); this.again(); };
    const late = setTimeout(() => fail('server'), 8000);
    ws.onopen = () => ws.send(JSON.stringify({ hello: secret }));
    ws.onmessage = e => { this.heard = now(); if (e.data === 'pong') return; let m; try { m = JSON.parse(e.data); } catch { return; } stats.got++;
      if (m.you) { clearTimeout(late); this.me = m.you; this.tries = 0; this.all = new Map(m.here.map(([id, p]) => [id, this.peer(id, p)])); this.set(true); this.push();
        this.beat = setInterval(() => { if (now() - this.heard > 12000) return fail('server'); try { ws.send('ping'); } catch {} }, 5000); if (first && !settled) { settled = true; first(); } }
      else if (m.left) this.all.delete(m.left); else if (m.id && m.id !== this.me) this.all.set(m.id, this.peer(m.id, m.p)); this.tell(); };
    ws.onclose = e => { clearTimeout(late); fail(e.code === 4001 ? 'full' : e.code === 4010 ? 'moved' : 'server'); };
  }
  again() { if (this.closed) return; clearTimeout(this.wait); this.wait = setTimeout(() => this.dial(), Math.min(4000, 300 * 2 ** this.tries++)); }
  end() { this.closed = true; clearInterval(this.beat); clearTimeout(this.wait); this.fns.forEach(([, bad]) => bad?.({ code: 'upstream_error' })); }
  peer(id, p) { return { peer: id, presence: p && typeof p === 'object' ? p : {}, sameTab: id === this.me, isMe: id === this.me, kind: 'viewer' }; }
  set(up) { if (this.up === up) return; this.up = up; if (cur === this) conn.forEach(f => f(up)); }
  tell() { if (this.due) return; this.due = true; setTimeout(() => { this.due = false; this.fns.forEach(([f]) => f({ peers: this.peers() })); }, 8); }
  peers() { return this.me ? [this.peer(this.me, this.mine), ...(this.up ? this.all.values() : [])] : []; }
  onPeers(f, bad) { const x = [f, bad]; this.fns.push(x); this.tell(); return () => { this.fns = this.fns.filter(y => y !== x); }; }
  push() { // whole state, at most every GAP ms
    if (this.timer) return; this.timer = setTimeout(() => { this.timer = 0; this.last = now(); if (!this.up || this.ws?.readyState !== 1) return; stats.sent++; this.ws.send(JSON.stringify({ p: this.mine })); }, Math.max(0, GAP - (now() - this.last))); }
  async presence(patch) { const next = { ...this.mine }; for (const k in patch) patch[k] === null ? delete next[k] : next[k] = patch[k]; const text = JSON.stringify(next), size = new TextEncoder().encode(text).length; stats.max = Math.max(stats.max, size);
    if (size > 4096) { stats.over++; throw new Error('invalid_argument'); } this.mine = JSON.parse(text); this.push(); this.tell(); }
  async leave() { this.closed = true; clearInterval(this.beat); clearTimeout(this.wait); clearTimeout(this.timer); if (cur === this) cur = null; try { if (this.ws?.readyState === 1) { this.ws.send(JSON.stringify({ p: this.mine })); this.ws.close(1000); } } catch {} }
}
const Relay = {
  // Resolves to the way into rooms if this copy of the game has a relay behind it, else null.
  async find() { if (!/^https?:$/.test(location.protocol)) return null; try { const r = await fetch('/relay', { cache: 'no-store', signal: AbortSignal.timeout(8000) }); return r.ok && (await r.json()).relay ? api : null; } catch { return null; } },
  stats, cut(v) { cut = v; if (v) cur?.ws?.close(); else cur?.again(); }, // for tests: pull the plug
};
const api = {
  connected: () => cur ? cur.up : true, onConnection(f) { conn.add(f); setTimeout(() => f(api.connected()), 0); return () => conn.delete(f); },
  join: name => new Promise((ok, no) => { const r = new Room(name.slice(-4)); cur = r; r.dial(e => { if (e) { if (cur === r) cur = null; no(e); } else ok(r); }); }),
};
root.Relay = Relay;
})(self);
globalThis.build?.('763eaa08'); // written by test/stamp.js
