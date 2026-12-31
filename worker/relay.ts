// The relay. It introduces the people in a room, passes their latest state to each other, and letters from one to another.
// Once a war begins it also keeps its clock (war.ts), so that no player's phone has to.
// It knows nothing about the game, stores nothing and logs nothing. (Anonymous numbers about wars go to stats.ts.)
import { DurableObject } from 'cloudflare:workers';
import type {
  CloseCode,
  Opaque,
  OpenWar,
  PageMessage,
  PersonId,
  RelayMessage,
  SyncRequest,
  Seat,
  Unchecked,
  WarBegins,
  Welcome,
} from '../src/protocol.ts';
import type { Attachment, Bucket, Claim, Env, Present } from './types.ts';
import { War, TURN, FAR, AWAY } from './war.ts';
import { answerReport } from './stats.ts';

const CODE = /^\/relay\/([a-hj-np-z]{4})$/; // the game's codes leave out I and O
const PEOPLE = 12; // eight players, and room for latecomers to be told it is full
const BYTES = 4096;
const RATE = 40;
const BURST = 80;
const QUIET = 25000;
const HELLO = 200; // what a hello or a letter needs around its content
const WHOLE = 262144;
const CLAIMS = 1500; // the largest war that may be opened again, and how long to wait for everyone to say what they have of it

// The presence that somebody sent, or null if it is not an object or too long. What is in it is for the pages to check.
const state = (p: unknown) =>
  p &&
  typeof p === 'object' &&
  !Array.isArray(p) &&
  new TextEncoder().encode(JSON.stringify(p)).length <= BYTES
    ? (p as Opaque)
    : null;

export default {
  async fetch(req, env) {
    const url = new URL(req.url);
    if (url.pathname === '/relay') {
      return Response.json({ relay: 1 }, { headers: { 'cache-control': 'no-store' } });
    }
    if (url.pathname === '/stat') return answerReport(req, env, url);
    const code = url.pathname.match(CODE)?.[1];
    if (!code) return new Response('No such room', { status: 404 });
    if (req.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
      return new Response('Expected a WebSocket', { status: 426 });
    }
    if (req.headers.get('origin') !== url.origin) return new Response('Wrong site', { status: 403 }); // only this copy of the game
    const ok = await env.JOINS.limit({ key: req.headers.get('cf-connecting-ip') || 'local' });
    if (!ok.success) return new Response('Too many tries', { status: 429 });
    return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(req);
  },
} satisfies ExportedHandler<Env>;

/**
 * One room: the people connected to it, and the war they are in. Connections outlive it, as Cloudflare puts it to sleep when nothing happens and
 * makes a new one when something does. So who somebody is stays with their connection (`Attachment`), and everything below may be gone at any time.
 */
export class Room extends DurableObject<Env> {
  // `declare`: the constructor makes them, but for `vote`.
  /** How much each connection may still send. */
  declare buckets: WeakMap<WebSocket, Bucket>;
  /** When it last looked for connections that went quiet, in ms. */
  declare swept: number;
  /** The war, also when it is over. Null before the first, and once it was forgotten. */
  declare war: War | null;
  /** Goes off at the next turn. Null while the clock stands still. */
  declare timer: ReturnType<typeof setTimeout> | null;
  /** Who follows the war, and from which seat. */
  declare on: Map<WebSocket, Seat>;
  /** What people say they have of a war that was forgotten. */
  declare claims: Map<WebSocket, Claim>;
  /** Goes off when one of them is picked. */
  declare vote?: ReturnType<typeof setTimeout> | null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    this.buckets = new WeakMap();
    this.swept = 0;
    this.war = null;
    this.timer = null;
    this.on = new Map();
    this.claims = new Map();
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  } // answered without waking the room
  /** Lets somebody in. The answer is their end of the connection. */
  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ born: Date.now() } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }
  /** Everybody else who is connected and said hello. */
  others(ws: WebSocket): [WebSocket, Present][] {
    // The last line leaves only those with an id, and whoever has one has all of `Present`.
    return this.ctx
      .getWebSockets()
      .filter((o) => o !== ws && o.readyState === 1)
      .map((o): [WebSocket, Attachment | null] => [o, o.deserializeAttachment()])
      .filter(([, a]) => a?.id) as [WebSocket, Present][];
  }
  /** Says something to everybody else. */
  tell(ws: WebSocket, msg: RelayMessage): void {
    const t = JSON.stringify(msg);
    for (const [o] of this.others(ws)) {
      try {
        o.send(t);
      } catch {}
    }
  }
  /** May this connection send one more message? */
  allow(ws: WebSocket): boolean {
    // a steady rate with room for a burst, per connection
    const t = Date.now();
    const b = this.buckets.get(ws) || { n: BURST, t, over: 0 };
    b.n = Math.min(BURST, b.n + ((t - b.t) / 1000) * RATE);
    b.t = t;
    this.buckets.set(ws, b);
    if (b.n >= 1) {
      b.n--;
      return true;
    }
    if (++b.over > 400) ws.close(4008, 'flood');
    return false;
  }
  sweep(): void {
    // let go of phones that went to sleep without saying goodbye
    const t = Date.now();
    if (t - this.swept < 5000) return;
    this.swept = t;
    for (const ws of this.ctx.getWebSockets()) {
      const a: Attachment | null = ws.deserializeAttachment();
      const seen = Math.max(
        +(this.ctx.getWebSocketAutoResponseTimestamp(ws) || 0),
        a?.seen || 0,
        a?.born || 0,
      );
      if (t - seen > QUIET) this.gone(ws, 4009, 'quiet');
    }
  }
  /** Somebody's connection is over: closes it, and tells the others. */
  gone(ws: WebSocket, code: CloseCode, why: string): void {
    this.on.delete(ws);
    this.claims.delete(ws);
    const a: Attachment | null = ws.deserializeAttachment();
    if (a?.id) {
      ws.serializeAttachment({ ...a, id: null });
      this.tell(ws, { left: a.id });
    }
    try {
      ws.close(code, why);
    } catch {}
  }

  /** Cloudflare calls this for every message but `ping`. It can be anything, from anybody. */
  async webSocketMessage(ws: WebSocket, text: string | ArrayBuffer): Promise<void> {
    if (
      typeof text !== 'string' ||
      text.length > (text.startsWith('{"open"') ? WHOLE : BYTES + HELLO) ||
      !this.allow(ws)
    ) {
      return;
    }
    let m: Unchecked<PageMessage> | null;
    try {
      m = JSON.parse(text);
    } catch {
      return;
    }
    if (!m || typeof m !== 'object') return;
    const a: Partial<Attachment> = ws.deserializeAttachment() || {};
    if (typeof m.hello === 'string') {
      // your id is a fingerprint of a secret only you hold, so nobody can pose as you
      if (a.id || !/^[a-z0-9]{20,40}$/.test(m.hello)) return;
      const h = new Uint8Array(await crypto.subtle.digest('SHA-256', new TextEncoder().encode(m.hello)));
      const id = Array.from(h.slice(0, 8), (b) => b.toString(16).padStart(2, '0')).join('');
      if (ws.deserializeAttachment()?.id || ws.readyState !== 1) return; // said hello twice at once, or gone meanwhile
      const tab = typeof m.tab === 'string' ? m.tab.slice(0, 20) : '';
      const n = Number.isInteger(m.n) ? (m.n as number) : 0;
      if (this.others(ws).some(([, b]) => b.id === id && tab && b.tab === tab && b.n > n)) {
        return ws.close(4011, 'late');
      } // a call this page gave up on, arriving after the one it made instead
      this.sweep();
      for (const [o, b] of this.others(ws)) {
        if (b.id === id) {
          this.on.delete(o);
          this.claims.delete(o);
          o.serializeAttachment({ ...b, id: null });
          try {
            o.close(4010, 'moved');
          } catch {}
        }
      } // same person, new connection
      const here = this.others(ws);
      const p = state(m.p) || {};
      if (here.length >= PEOPLE && !this.war?.seats.includes(id)) return ws.close(4001, 'full');
      ws.serializeAttachment({ ...a, id, tab, n, p, seen: Date.now() });
      ws.send(
        JSON.stringify({
          you: id,
          here: here.map(([, b]) => [b.id, b.p]),
          ...this.about(id),
        } satisfies Welcome),
      );
      return this.tell(ws, { id, p }); // whoever calls again brings their state along, so nobody sees them without a name for a moment
    }
    if (a.id && typeof m.to === 'string' && typeof m.m === 'string') {
      // a letter for one person in the room
      const o = this.others(ws).find(([, b]) => b.id === m.to)?.[0];
      try {
        o?.send(JSON.stringify({ from: a.id, m: m.m } satisfies RelayMessage));
      } catch {}
      return;
    }
    if (a.id && (m.open || m.sync || m.c || m.a !== undefined)) return this.play(ws, a.id, m);
    if (!a.id || !state(m.p)) return;
    ws.serializeAttachment({ ...a, p: m.p, seen: Date.now() });
    this.tell(ws, { id: a.id, p: m.p as Opaque }); // `state` has just looked at it
    this.sweep();
    const i = (m.p as Opaque).bye ? (this.war?.seats.indexOf(a.id) ?? -1) : -1;
    if (i >= 0) {
      this.on.delete(ws);
      this.war!.heard[i] = -Infinity;
      this.war!.leave(i);
    } // left on purpose: no need to wait
  }

  // ---- the war -------------------------------------------------------------------------
  // What pages send here and what they get is in src/protocol.ts: `WarOrder` and `WarMessage`.
  /** Is anybody following the war? */
  following(): boolean {
    return [...this.on.keys()].some((o) => o.readyState === 1);
  }
  /**
   * Only the players know that a war has ended. Once all who are there say so, it makes room for the next one, but is kept until then for whoever
   * still has to catch up.
   */
  finished(): boolean {
    const w = this.war;
    const t = Date.now();
    return (
      !!w?.over.size &&
      [...this.on].every(([o, i]) => o.readyState !== 1 || w.over.has(i) || t - w.heard[i] > AWAY)
    );
  }
  /** What somebody who comes in should know about the war. */
  about(id: PersonId): Partial<WarBegins> {
    if (this.finished()) return {};
    const w = this.war;
    const mine = w?.seats.includes(id);
    // `!`: without a war it is neither of the two.
    return mine || (w && this.following()) ? { war: { w: w!.w, by: w!.by, go: mine ? w!.go : null } } : {};
  }
  /** A `WarOrder` of somebody. Nothing in it has been looked at. */
  play(ws: WebSocket, id: PersonId, m: Unchecked<PageMessage>): void {
    const t = Date.now();
    const say = (o: RelayMessage) => {
      try {
        ws.send(JSON.stringify(o));
      } catch {}
    };
    const w = this.war;
    if (m.open) {
      if (!War.good(m.open, id)) return;
      if (w && this.following() && !this.finished()) return say(w.w === m.open.w ? { old: 1 } : { no: 1 });
      // `!`: without a turn this is false. `as`: `good` has just looked at it, but the compiler forgets that inside a function.
      const again = m.open.turn! > 0 || [...this.claims.values()].some((c) => c.w === (m.open as OpenWar).w);
      this.war = new War(m.open, id, t);
      this.on.clear();
      const news = JSON.stringify(this.about(id));
      const claims = [...this.claims];
      this.claims.clear();
      clearTimeout(this.timer);
      this.timer = null;
      this.run();
      if (again) {
        this.sync(ws, id, { era: this.war.eras.at(-1)![0], at: this.war.turn });
        for (const [o, c] of claims) if (o !== ws) this.sync(o, c.id, c);
      } else {
        for (const o of this.ctx.getWebSockets()) {
          if (o.readyState === 1 && o.deserializeAttachment()?.id) {
            try {
              o.send(news);
            } catch {}
          }
        }
      }
      return;
    }
    if (m.sync) return this.sync(ws, id, m.sync); // if it is no object, its fields are undefined
    const i = this.on.get(ws);
    if (i === undefined || !w) return say({ none: 1 });
    w.heard[i] = t;
    if (!this.timer) {
      w.wake(t);
      this.run();
    }
    if (m.over) w.over.add(i);
    else if (m.a !== undefined) w.over.delete(i);
    if (Array.isArray(m.c)) w.command(i, m.c[0], m.c[1]);
    if (m.me) w.back(i);
    if (Array.isArray(m.k)) {
      const bad = w.mark(i, m.k[0], m.k[1], [...this.on.values()].filter((k) => !w.gone.has(k)).length);
      const good = bad && w.seats[bad.good];
      if (bad) {
        for (const [o, k] of this.on) {
          if (bad.off.includes(k)) {
            this.on.delete(o);
            try {
              o.send(JSON.stringify({ off: good! } satisfies RelayMessage));
            } catch {}
          }
        }
      }
    }
  }
  /** Somebody wants to follow the war. Nothing in `c` has been looked at, unless it comes from this room itself. */
  sync(ws: WebSocket, id: PersonId, c: Unchecked<SyncRequest>): void {
    const w = this.war;
    const say = (o: RelayMessage) => {
      try {
        ws.send(JSON.stringify(o));
      } catch {}
    };
    if (!c || (typeof c.w !== 'string' && !w)) return;
    if (!w) {
      // forgotten. Whoever has the most of it opens it again, so nobody loses a moment
      this.claims.set(ws, { ...c, id, at: Number.isInteger(c.at) ? (c.at as number) : 0 });
      const pick = () => {
        clearTimeout(this.vote!);
        this.vote = null;
        const all = [...this.claims].filter(([o]) => o.readyState === 1).sort((a, b) => b[1].at - a[1].at);
        if (this.war || !all.length) return;
        try {
          all[0][0].send(JSON.stringify({ need: all.at(-1)![1].at } satisfies RelayMessage));
        } catch {}
        this.claims.delete(all[0][0]);
      }; // should they not answer, somebody else is asked next time
      // `as`: nobody looks at `n`. A wrong one only makes the wait shorter or longer, and it ends after `CLAIMS` anyway.
      if (this.claims.size >= (c.n as number)) return pick();
      this.vote ||= setTimeout(pick, CLAIMS);
      return;
    }
    const i = w.seats.indexOf(id);
    if ((c.w !== undefined && c.w !== w.w) || i < 0) return say({ no: 1 });
    if (!w.fits(c.era, c.at) || (w.turn - c.at > FAR && this.following())) return say({ old: 1 });
    w.heard[i] = Date.now();
    for (const got of w.marks.values()) got.delete(i);
    this.on.set(ws, i);
    if (!this.timer) {
      w.wake(Date.now());
      this.run();
    }
    say({ sync: w.since(c.at) });
  }
  // Only while somebody is there, as a room with a timer costs the owner time. Each wait is set by when the next turn is due: a plain interval of the same length drifts past it, and then turns come in pairs.
  run(): void {
    this.timer ||= setTimeout(
      () => {
        this.timer = null;
        const out = this.war!.due(Date.now());
        if (!out) return;
        this.run();
        this.sweep();
        for (const m of out) {
          const text = JSON.stringify(m);
          for (const o of this.on.keys()) {
            try {
              o.send(text);
            } catch {}
          }
        }
      },
      Math.min(TURN, Math.max(1, this.war!.next - Date.now())),
    );
  }
  /** Cloudflare calls this when a page has hung up. */
  async webSocketClose(ws: WebSocket): Promise<void> {
    this.gone(ws, 1000, '');
  }
  /** Cloudflare calls this when a connection failed. */
  async webSocketError(ws: WebSocket): Promise<void> {
    this.gone(ws, 1011, '');
  }
}
