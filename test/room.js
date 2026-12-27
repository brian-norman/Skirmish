// A stand-in for the relay, worse than the real one: delayed, lossy, merged, 4 KB limit. Loads before the page and keeps relay-client.js out.
module.exports = ({ min = 40, max = 160, drop = 0.1 } = {}) => {
  const id = Math.random().toString(36).slice(2, 12), wait = ms => new Promise(r => setTimeout(r, ms)), rooms = new Map(); let up = true; const conn = [];
  self.__peer = id; self.__wire = { max: 0, sent: 0 }; self.__cut = v => { up = !v; conn.forEach(f => f(up)); };
  class Room { constructor(name, key) { const id = this.id = this.key = key || self.__peer; this.name = name; this.bc = new BroadcastChannel('mock-' + name); this.all = new Map([[id, { peer: id, sameTab: true, presence: {}, n: Date.now(), at: Infinity }]]); this.fns = []; this.n = Date.now(); this.q = false; this.letters = () => {}; this.late = new Map();
      this.bc.onmessage = async ({ data }) => { if (data.to) { if (up && data.to === id) { await wait(max); if (up && !this.closed) this.letters(data.from, data.m); } return; } if (!up || Math.random() < drop) return; await wait(min + Math.random() * (max - min)); if (!up || this.closed) return; if (data.left) { this.all.delete(data.left); return this.tell(); }
        const old = this.all.get(data.peer); if (old && old.n > data.n) return; const same = old && old.n === data.n; if (same) { old.at = Date.now(); return; } this.all.set(data.peer, { peer: data.peer, sameTab: false, presence: JSON.parse(data.p), n: data.n, at: Date.now() }); this.tell(); };
      this.beat = setInterval(() => { this.push(); for (const [k, p] of this.all) if (Date.now() - p.at > 4000) { this.all.delete(k); this.tell(); } }, 700); this.push(); }
    push() { if (up && !this.closed) { self.__wire.sent++; this.bc.postMessage({ peer: this.id, p: JSON.stringify(this.all.get(this.id).presence), n: this.n }); } }
    tell() { this.snap = null; if (this.due) return; this.due = true; setTimeout(() => { this.due = false; this.fns.forEach(f => f({ peers: this.peers() })); }, 16); }
    post(to, m) { if (new TextEncoder().encode(m).length > 4096) throw new Error('letter too long'); if (!up || this.closed) return false; self.__wire.sent++; this.bc.postMessage({ to, from: this.id, m }); return true; }
    onPost(f) { this.letters = f; }
    peers() { return this.snap ||= Object.freeze([...this.all.values()].filter(p => up || p.sameTab)); }
    onPeers(f) { this.fns.push(f); this.tell(); return () => {}; }
    async presence(patch) { const me = this.all.get(this.id), next = { ...me.presence }; for (const k in patch) patch[k] === null ? delete next[k] : next[k] = JSON.parse(JSON.stringify(patch[k])); const size = new TextEncoder().encode(JSON.stringify(next)).length; self.__wire.max = Math.max(self.__wire.max, size); if (size > 4096) { self.__wire.over = size; throw new Error('invalid_argument'); }
      me.presence = next; this.n++; this.tell(); if (!this.q) { this.q = true; setTimeout(() => { this.q = false; this.push(); }, 33); } }
    async leave() { this.push(); this.bc.postMessage({ left: this.id }); this.closed = true; clearInterval(this.beat); setTimeout(() => this.bc.close(), 50); } }
  const ns = { connected: () => up, onConnection: f => { conn.push(f); setTimeout(() => f(up), 200); return () => {}; }, join: async (name, key) => { await wait(100); const r = new Room(name, key); rooms.set(name, r); return r; } };
  const find = async () => { await wait(100); return ns; }; Object.defineProperty(self, 'Relay', { get: () => ({ find }), set() {} });
};
