// The browser's side of worker/relay.ts: join a room, share a small state, see everyone else's, and follow the clock of a war.
// A phone's connection often dies without a word, so nothing here waits long: an open line that says nothing is dropped and dialled again.
import type {
  Hello,
  HeardPresence,
  Letter,
  LetterTo,
  OneOf,
  PageMessage,
  PersonId,
  Presence,
  PresencePatch,
  RelayMessage,
  WarMessage,
  WarNews,
  WarOrder,
} from './protocol.ts';

/** Somebody in the room. */
export interface Peer {
  peer: PersonId;
  presence: HeardPresence;
  /** It is this page itself. */
  sameTab: boolean;
}
/** The connection stands, for the first time or again. */
interface Connected {
  up: 1;
  /** The war that is on here, if there is one. */
  war: WarNews | undefined;
}
/** What `onWords` tells. */
export type Word = OneOf<WarMessage | Connected>;
/** Why a room was left. full, moved: by order of the relay (`CloseCode` 4001 and 4010). server: no connection. */
type WhyClosed = 'full' | 'moved' | 'server';
/** Counts for the tests. max: the most bytes a presence had, over: how many were too big. sent, got: messages. */
interface Counts {
  max: number;
  sent: number;
  got: number;
  over: number;
}
/** The way into rooms. */
export interface RelayApi {
  /** Is the room we are in connected? True outside any room. */
  connected(): boolean;
  /**
   * Enters the room whose code is the last four letters of `name`. Fails with a `WhyClosed` as its message.
   * `key`: the secret that makes you the same person again, to come back to a room you were in.
   */
  join(name: string, key?: string): Promise<Room>;
}
export type { Room };
type Timer = ReturnType<typeof setTimeout>;

const GAP = 60;
const now = () => performance.now();
const secret = Array.from(crypto.getRandomValues(new Uint8Array(20)), (b) => (b % 36).toString(36)).join('');
const tab = Math.random().toString(36).slice(2, 12);
let calls = 0; // so that the relay can tell this page's calls apart, and which came last
let cur: Room | null = null; // the room we are in
let cut = false;
const stats: Counts = { max: 0, sent: 0, got: 0, over: 0 };
const base = () => location.origin.replace(/^http/, 'ws') + '/relay/';

/** One room as this page sees it. It dials again by itself whenever the connection is lost, until `leave` or `end`. */
class Room {
  // `declare`: the constructor makes them. Those with a `?` are missing until they are first needed.
  declare code: string;
  /** The secret that makes you who you are here. */
  declare key: string;
  /** Who listens to letters: `onPost`. */
  declare letters: (from: PersonId, m: string) => void;
  /** Who listens to what the relay says about the war: `onWords`. */
  declare words: (m: Word) => void;
  /** The last war that the relay told of. */
  declare war: WarNews | null;
  /** When anything last came, in ms, as all moments here. */
  declare heard: number;
  /** Your own presence, as the others are to see it. */
  declare mine: Presence;
  /** Who you are, or null until the relay has said it. */
  declare me: PersonId | null;
  /** Everyone else in the room. */
  declare all: Map<PersonId, Peer>;
  /** Who listens to people coming, going and changing: `onPeers`. */
  declare fns: [f: (room: { peers: Peer[] }) => void, bad: ((why: WhyClosed) => void) | undefined][];
  /** The connection stands, and the relay has answered. */
  declare up: boolean;
  /** How many times in a row it has dialled in vain. */
  declare tries: number;
  /** When the presence was last sent. */
  declare last: number;
  /** It was left, or ended. Nothing dials again. */
  declare closed?: boolean;
  declare ws?: WebSocket | null;
  /** When it last dialled. */
  declare dialled?: number;
  /** Gives up on the connection there is. */
  declare lapse?: () => void;
  /** The timer that asks for a sign of life. */
  declare beat?: Timer;
  /** The timer to dial again. */
  declare wait?: Timer;
  /** The timer to send the presence, 0 when none is on. */
  declare timer?: Timer | 0;
  /** The listeners of `fns` are about to be told. */
  declare due?: boolean;
  /** net.ts: why it gave up on this room. */
  declare why?: string;

  constructor(code: string, key: string) {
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
  /** Connects. first: for the first time, and this is told how it went, with an error if it failed. */
  dial(first?: (e?: Error) => void): void {
    if (this.closed || cut) return;
    const ws = (this.ws = new WebSocket(base() + this.code));
    const n = ++calls;
    let settled = false;
    this.dialled = now();
    const fail = (why: WhyClosed) => {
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
    ws.onopen = () => ws.send(JSON.stringify({ hello: this.key, tab, n, p: this.mine } satisfies Hello));
    ws.onmessage = (e) => {
      if (this.ws !== ws) return;
      this.heard = now();
      if (e.data === 'pong') return;
      // The relay is ours, so its messages are taken to have the right shape. What it only passes on has types that say so (protocol.ts).
      let m: RelayMessage;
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
        return this.words(m as WarMessage); // whatever is left is about the war
      }
      this.tell();
    };
    ws.onclose = (e) => {
      clearTimeout(late);
      fail(e.code === 4001 ? 'full' : e.code === 4010 ? 'moved' : 'server');
    };
  }
  /** Dials again, after a wait that gets longer every time. */
  again(): void {
    if (this.closed) return;
    clearTimeout(this.wait);
    this.wait = setTimeout(
      () => this.dial(),
      Math.min(3000, 250 * 2 ** this.tries++) * (0.8 + Math.random() * 0.4),
    );
  }
  /** The phone is back, or has a network again: do not wait for a timer to find out where we stand. */
  wake(): void {
    if (this.closed || cut) return;
    const ws = this.ws;
    if (!ws) {
      this.tries = 0;
      clearTimeout(this.wait);
      return this.dial();
    }
    if (!this.up) {
      if (this.me && now() - this.dialled! > 1500) {
        this.tries = 0;
        this.lapse!();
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
  /** Nothing has come for too long. */
  redial(): void {
    if (this.up) {
      this.tries = 0;
      this.lapse?.();
    }
  }
  /** Seconds since anything came. */
  quiet(): number {
    return (now() - this.heard) / 1000;
  }
  /** Lets the relay know that we are there. */
  ping(): void {
    if (this.up && this.ws?.readyState === 1) this.ws.send('ping');
  }
  /** Something for the clock of the war. Returns whether it was sent. */
  order(m: WarOrder): boolean {
    if (!this.up || this.ws?.readyState !== 1) return false;
    stats.sent++;
    this.ws.send(JSON.stringify(m));
    return true;
  }
  /** f: is told what the relay says about the war. There is one at a time. */
  onWords(f: (m: Word) => void): void {
    this.words = f;
  }
  /** A letter to one person, up to 4 KB. Returns whether it was sent. */
  post(to: PersonId, m: Letter): boolean {
    if (this.up && this.ws?.readyState === 1) {
      stats.sent++;
      this.ws.send(JSON.stringify({ to, m } satisfies LetterTo));
      return true;
    }
    return false;
  }
  /** f: is given every letter. There is one at a time. */
  onPost(f: (from: PersonId, m: string) => void): void {
    this.letters = f;
  }
  /** It is over with this room, and not because we left. */
  end(why: WhyClosed): void {
    this.closed = true;
    clearInterval(this.beat);
    clearTimeout(this.wait);
    this.fns.forEach(([, bad]) => bad?.(why));
  }
  /** p: a presence as it arrived. `as`: only that it is an object is looked at here, and `HeardPresence` says what is taken on trust. */
  peer(id: PersonId, p: unknown): Peer {
    return {
      peer: id,
      presence: p && typeof p === 'object' ? (p as HeardPresence) : {},
      sameTab: id === this.me,
    };
  }
  /** Tells everyone who listens, a moment later and once for all that happens until then. */
  tell(): void {
    if (this.due) return;
    this.due = true;
    setTimeout(() => {
      this.due = false;
      this.fns.forEach(([f]) => f({ peers: this.peers() }));
    }, 8);
  }
  /** Everyone in the room, this page first. Without a connection only this page, and nobody before the first. */
  peers(): Peer[] {
    return this.me ? [this.peer(this.me, this.mine), ...(this.up ? this.all.values() : [])] : [];
  }
  /** f: is told who is there whenever that changes. bad: is told when the room is over. Returns how to stop it. */
  onPeers(f: (room: { peers: Peer[] }) => void, bad?: (why: WhyClosed) => void): () => void {
    const x: (typeof this.fns)[number] = [f, bad];
    this.fns.push(x);
    this.tell();
    return () => {
      this.fns = this.fns.filter((y) => y !== x);
    };
  }
  /** Sends the presence soon. */
  push(): void {
    // whole state, at most every GAP ms
    if (this.timer) return;
    this.timer = setTimeout(
      () => {
        this.timer = 0;
        this.last = now();
        if (!this.up || this.ws?.readyState !== 1) return;
        stats.sent++;
        this.ws.send(JSON.stringify({ p: this.mine } satisfies PageMessage));
      },
      Math.max(0, GAP - (now() - this.last)),
    );
  }
  /** Changes what the others see of you. Fails if that gets too big. */
  async presence(patch: PresencePatch): Promise<void>;
  // Inside, by name: `for` gives any string.
  async presence(patch: Record<string, unknown>): Promise<void> {
    const next: Record<string, unknown> = { ...this.mine };
    for (const k in patch) patch[k] === null ? delete next[k] : (next[k] = patch[k]);
    const text = JSON.stringify(next);
    const size = new TextEncoder().encode(text).length;
    stats.max = Math.max(stats.max, size);
    if (size > 4096) {
      stats.over++;
      throw new Error('invalid_argument');
    }
    this.mine = JSON.parse(text);
    this.push();
    this.tell();
  }
  /** Out of the room, for good. */
  async leave(): Promise<void> {
    this.closed = true;
    clearInterval(this.beat);
    clearTimeout(this.wait);
    clearTimeout(this.timer);
    if (cur === this) cur = null;
    try {
      if (this.ws?.readyState === 1) {
        this.ws.send(JSON.stringify({ p: this.mine } satisfies PageMessage));
        this.ws.close(1000);
      }
    } catch {}
  }
}
/** The server for online play. */
export const Relay = {
  /** Resolves to the way into rooms, or to null if this copy of the game has no relay behind it. Fails if there was no telling: no network, or a server in trouble. */
  async find(): Promise<RelayApi | null> {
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
  /** For tests: pulls the plug, or puts it back. */
  cut(v: boolean): void {
    cut = v;
    if (v) cur?.ws?.close();
    else cur?.again();
  },
};
const api: RelayApi = {
  connected: () => (cur ? cur.up : true),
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
