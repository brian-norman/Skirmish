// The relay. It introduces the people in a room, passes their latest state to each other, and letters from one to another.
// It knows nothing about the game, stores nothing and logs nothing. (Anonymous numbers about wars go to stats.mjs.)
import { DurableObject } from 'cloudflare:workers';
import { stat } from './stats.mjs';

const CODE = /^\/relay\/([a-hj-np-z]{4})$/;   // the game's codes leave out I and O
const PEOPLE = 12, // eight players, and room for latecomers to be told it is full
   BYTES = 4096, RATE = 40, BURST = 80, QUIET = 25000;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/relay') return Response.json({ relay: 1 }, { headers: { 'cache-control': 'no-store' } });
    if (url.pathname === '/stat') return stat(req, env, url);
    const code = url.pathname.match(CODE)?.[1];
    if (!code) return new Response('No such room', { status: 404 });
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') return new Response('Expected a WebSocket', { status: 426 });
    if (req.headers.get('origin') !== url.origin) return new Response('Wrong site', { status: 403 }); // only this copy of the game
    const ok = await env.JOINS.limit({ key: req.headers.get('cf-connecting-ip') || 'local' });
    if (!ok.success) return new Response('Too many tries', { status: 429 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
};

export class Room extends DurableObject {
  constructor(ctx, env) { super(ctx, env); this.buckets = new WeakMap(); this.swept = 0;
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong')); } // answered without waking the room
  async fetch() {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server); server.serializeAttachment({ born: Date.now() });
    return new Response(null, { status: 101, webSocket: client });
  }
  others(ws) { return this.ctx.getWebSockets().filter(o => o !== ws && o.readyState === 1).map(o => [o, o.deserializeAttachment()]).filter(([, a]) => a?.id); }
  tell(ws, msg) { const t = JSON.stringify(msg); for (const [o] of this.others(ws)) try { o.send(t); } catch {} }
  allow(ws) { // a steady rate with room for a burst, per connection
    const t = Date.now(), b = this.buckets.get(ws) || { n: BURST, t, over: 0 }; b.n = Math.min(BURST, b.n + (t - b.t) / 1000 * RATE); b.t = t; this.buckets.set(ws, b);
    if (b.n >= 1) { b.n--; return true; } if (++b.over > 400) ws.close(4008, 'flood'); return false;
  }
  sweep() { // let go of phones that went to sleep without saying goodbye
    const t = Date.now(); if (t - this.swept < 5000) return; this.swept = t;
    for (const ws of this.ctx.getWebSockets()) { const a = ws.deserializeAttachment(), seen = Math.max(+(this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0), a?.seen || 0, a?.born || 0); if (t - seen > QUIET) this.gone(ws, 4009, 'quiet'); }
  }
  gone(ws, code, why) { const a = ws.deserializeAttachment(); if (a?.id) { ws.serializeAttachment({ ...a, id: null }); this.tell(ws, { left: a.id }); } try { ws.close(code, why); } catch {} }

  async webSocketMessage(ws, text) {
    if (typeof text !== 'string' || text.length > BYTES + 100 || !this.allow(ws)) return;
    let m; try { m = JSON.parse(text); } catch { return; }
    if (!m || typeof m !== 'object') return;
    const a = ws.deserializeAttachment() || {};
    if (typeof m.hello === 'string') { // your id is a fingerprint of a secret only you hold, so nobody can pose as you
      if (a.id || !/^[a-z0-9]{20,40}$/.test(m.hello)) return;
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m.hello))), id = Array.from(h.slice(0, 8), b => b.toString(16).padStart(2, '0')).join('');
      if (ws.deserializeAttachment()?.id) return; // said hello twice at once
      this.sweep();
      for (const [o, b] of this.others(ws)) if (b.id === id) { o.serializeAttachment({ ...b, id: null }); try { o.close(4010, 'moved'); } catch {} } // same person, new connection
      const here = this.others(ws); if (here.length >= PEOPLE) return ws.close(4001, 'full');
      ws.serializeAttachment({ ...a, id, p: {}, seen: Date.now() });
      ws.send(JSON.stringify({ you: id, here: here.map(([, b]) => [b.id, b.p]) }));
      return this.tell(ws, { id, p: {} });
    }
    if (a.id && typeof m.to === 'string' && typeof m.m === 'string') { // a letter for one person in the room
      const o = this.others(ws).find(([, b]) => b.id === m.to)?.[0]; try { o?.send(JSON.stringify({ from: a.id, m: m.m })); } catch {} return; }
    if (!a.id || !m.p || typeof m.p !== 'object' || Array.isArray(m.p) || new TextEncoder().encode(JSON.stringify(m.p)).length > BYTES) return;
    ws.serializeAttachment({ ...a, p: m.p, seen: Date.now() });
    this.tell(ws, { id: a.id, p: m.p }); this.sweep();
  }
  async webSocketClose(ws) { this.gone(ws, 1000, ''); }
  async webSocketError(ws) { this.gone(ws, 1011, ''); }
}
