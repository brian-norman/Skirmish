'use strict';
// The browser's side of worker/relay.mjs: join a room, share a small state, see everyone else's, and follow the clock of a war.
// A phone's connection often dies without a word, so nothing here waits long: an open line that says nothing is dropped and dialled again.
((root) => {
  const GAP = 60,
    now = () => performance.now();
  const secret = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => (b % 36).toString(36)).join(
    '',
  );
  const tab = Math.random().toString(36).slice(2, 12);
  let calls = 0; // so that the relay can tell this page's calls apart, and which came last
  let cur = null,
    cut = false;
  const stats = { max: 0, sent: 0, got: 0, over: 0 };
  const base = () => location.origin.replace(/^http/, 'ws') + '/relay/';

  class Room {
    constructor(code, key) {
      this.code = code;
      this.key = key;
      this.letters = () => {};
      this.words = () => {};
      this.war = null;
      this.heard = 0;
      this.mine = {};
      this.me = null;
      this.all = new Map();
      this.fns = [];
      this.up = false;
      this.tries = 0;
      this.last = 0;
    }
    dial(first) {
      if (this.closed || cut) return;
      const ws = (this.ws = new WebSocket(base() + this.code)),
        n = ++calls;
      let settled = false;
      this.dialled = now();
      const fail = (why) => {
        if (this.ws !== ws) return;
        this.ws = null;
        clearInterval(this.beat);
        this.up = false;
        try {
          ws.close();
        } catch {}
        if (first && !settled) {
          settled = true;
          this.closed = true;
          return first(new Error(why));
        }
        if (why === 'moved') return this.end(why);
        this.again();
      };
      this.lapse = () => fail('server');
      const late = setTimeout(() => fail('server'), first ? 8000 : 5000);
      ws.onopen = () => ws.send(JSON.stringify({ hello: this.key, tab, n, p: this.mine }));
      ws.onmessage = (e) => {
        if (this.ws !== ws) return;
        this.heard = now();
        if (e.data === 'pong') return;
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        stats.got++;
        if (m.from) return this.letters(m.from, m.m);
        if (m.you) {
          clearTimeout(late);
          this.me = m.you;
          this.tries = 0;
          this.all = new Map(m.here.map(([id, p]) => [id, this.peer(id, p)]));
          this.war = m.war || null;
          clearInterval(this.beat);
          this.up = true;
          this.push();
          this.words({ up: 1, war: m.war });
          this.beat = setInterval(() => {
            if (now() - this.heard > 9000) return fail('server');
            try {
              ws.send('ping');
            } catch {}
          }, 4000);
          if (first && !settled) {
            settled = true;
            first();
          }
        } else if (m.left) {
          if (!this.all.get(m.left)?.presence.bye) this.all.delete(m.left);
        } // a goodbye stays to be read: it can arrive together with the leaving
        else if (m.id) {
          if (m.id !== this.me) this.all.set(m.id, this.peer(m.id, m.p));
        } else {
          if (m.war) this.war = m.war;
          return this.words(m);
        }
        this.tell();
      };
      ws.onclose = (e) => {
        clearTimeout(late);
        fail(e.code === 4001 ? 'full' : e.code === 4010 ? 'moved' : 'server');
      };
    }
    again() {
      if (this.closed) return;
      clearTimeout(this.wait);
      this.wait = setTimeout(
        () => this.dial(),
        Math.min(3000, 250 * 2 ** this.tries++) * (0.8 + Math.random() * 0.4),
      );
    }
    wake() {
      // the phone is back, or has a network again: do not wait for a timer to find out where we stand
      if (this.closed || cut) return;
      const ws = this.ws;
      if (!ws) {
        this.tries = 0;
        clearTimeout(this.wait);
        return this.dial();
      }
      if (!this.up) {
        if (this.me && now() - this.dialled > 1500) {
          this.tries = 0;
          this.lapse();
        }
        return;
      } // this call began on a network that may be gone
      const t = now();
      try {
        ws.send('ping');
      } catch {}
      setTimeout(() => {
        if (this.ws === ws && this.up && !(this.heard > t)) this.lapse?.();
      }, 1500);
    }
    redial() {
      if (this.up) {
        this.tries = 0;
        this.lapse?.();
      }
    } // nothing has come for too long
    quiet() {
      return (now() - this.heard) / 1000;
    } // seconds since anything came
    ping() {
      if (this.up && this.ws?.readyState === 1) this.ws.send('ping');
    }
    order(m) {
      if (!this.up || this.ws?.readyState !== 1) return false;
      stats.sent++;
      this.ws.send(JSON.stringify(m));
      return true;
    } // something for the clock of the war
    onWords(f) {
      this.words = f;
    }
    post(to, m) {
      if (this.up && this.ws?.readyState === 1) {
        stats.sent++;
        this.ws.send(JSON.stringify({ to, m }));
        return true;
      }
      return false;
    } // a letter to one person, up to 4 KB
    onPost(f) {
      this.letters = f;
    }
    end(why) {
      this.closed = true;
      clearInterval(this.beat);
      clearTimeout(this.wait);
      this.fns.forEach(([, bad]) => bad?.(why));
    }
    peer(id, p) {
      return { peer: id, presence: p && typeof p === 'object' ? p : {}, sameTab: id === this.me };
    }
    tell() {
      if (this.due) return;
      this.due = true;
      setTimeout(() => {
        this.due = false;
        this.fns.forEach(([f]) => f({ peers: this.peers() }));
      }, 8);
    }
    peers() {
      return this.me ? [this.peer(this.me, this.mine), ...(this.up ? this.all.values() : [])] : [];
    }
    onPeers(f, bad) {
      const x = [f, bad];
      this.fns.push(x);
      this.tell();
      return () => {
        this.fns = this.fns.filter((y) => y !== x);
      };
    }
    push() {
      // whole state, at most every GAP ms
      if (this.timer) return;
      this.timer = setTimeout(
        () => {
          this.timer = 0;
          this.last = now();
          if (!this.up || this.ws?.readyState !== 1) return;
          stats.sent++;
          this.ws.send(JSON.stringify({ p: this.mine }));
        },
        Math.max(0, GAP - (now() - this.last)),
      );
    }
    async presence(patch) {
      const next = { ...this.mine };
      for (const k in patch) patch[k] === null ? delete next[k] : (next[k] = patch[k]);
      const text = JSON.stringify(next),
        size = new TextEncoder().encode(text).length;
      stats.max = Math.max(stats.max, size);
      if (size > 4096) {
        stats.over++;
        throw new Error('invalid_argument');
      }
      this.mine = JSON.parse(text);
      this.push();
      this.tell();
    }
    async leave() {
      this.closed = true;
      clearInterval(this.beat);
      clearTimeout(this.wait);
      clearTimeout(this.timer);
      if (cur === this) cur = null;
      try {
        if (this.ws?.readyState === 1) {
          this.ws.send(JSON.stringify({ p: this.mine }));
          this.ws.close(1000);
        }
      } catch {}
    }
  }
  const Relay = {
    // Resolves to the way into rooms, or to null if this copy of the game has no relay behind it. Fails if there was no telling: no network, or a server in trouble.
    async find() {
      if (!/^https?:$/.test(location.protocol)) return null;
      const r = await fetch('/relay', { cache: 'no-store', signal: AbortSignal.timeout(8000) });
      if (r.status === 429 || r.status >= 500) throw new Error('server');
      try {
        return r.ok && (await r.json()).relay ? api : null;
      } catch {
        return null;
      }
    },
    stats,
    cut(v) {
      cut = v;
      if (v) cur?.ws?.close();
      else cur?.again();
    }, // for tests: pull the plug
  };
  const api = {
    connected: () => (cur ? cur.up : true),
    // key: the secret that makes you the same person again, to come back to a room you were in
    join: (name, key = secret) =>
      new Promise((ok, no) => {
        const r = new Room(name.slice(-4), key);
        cur = r;
        r.dial((e) => {
          if (e) {
            if (cur === r) cur = null;
            no(e);
          } else ok(r);
        });
      }),
  };
  addEventListener('online', () => cur?.wake());
  document.addEventListener('visibilitychange', () => {
    if (!document.hidden) cur?.wake();
  });
  root.Relay = Relay;
})(self);
