// The browser's side of worker/relay.ts: join a room, share a small state, see everyone else's, and follow the clock of a war.
// A phone's connection often dies without a word, so nothing here waits long: an open line that says nothing is dropped and dialled again.
import { after, cancel, every, milliseconds } from './net/clock.ts';
import type { Timer } from './net/clock.ts';
import { CODE_LENGTH } from './net/limits.ts';
import type {
  CloseCode,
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
  Welcome,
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
/** Who listens to people coming, going and changing, and who to the end of the room. */
type PeersListener = [changed: (room: { peers: Peer[] }) => void, ended?: (why: WhyClosed) => void];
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

/** `WebSocket.OPEN`. */
const OPEN = 1;
/** The largest presence that the relay takes, in bytes. */
const LARGEST_PRESENCE = 4096;

// All in ms.
/** How long the relay may take to answer on the way into a room, and when dialling again. */
const FIRST_ANSWER_WITHIN = 8000;
const ANSWER_WITHIN = 5000;
/** How often to ask for a sign of life, and after how long without any the line is dead. */
const PING_EVERY = 4000;
const DEAD_AFTER = 9000;
/** How long to wait before dialling again. It doubles every time. */
const REDIAL_AFTER = 250;
const REDIAL_AFTER_AT_MOST = 3000;
/** Each of these waits is made longer or shorter by chance, by up to a fifth, so that not everyone dials at once when the server is back. */
const REDIAL_SPREAD = 0.4;
/** When the phone is back: how long a line has to show that it is alive, and how old a call may be. */
const PROVE_WITHIN = 1500;
/** The least time between two messages with our presence. */
const PRESENCE_EVERY = 60;
/** How long to collect what happens before telling those who listen. */
const TELL_AFTER = 8;
/** How long the server may take to say that it is there. */
const FIND_WITHIN = 8000;

/** What makes you who you are, unless you come back with the one of before. */
const secret = Array.from(crypto.getRandomValues(new Uint8Array(20)), (byte) =>
  (byte % 36).toString(36),
).join('');
/** A random name for this page. */
const tab = Math.random().toString(36).slice(2, 12);

const line: { room: Room | null; calls: number; isCut: boolean } = {
  /** The room we are in, or on the way into. */
  room: null,
  /** How many calls this page has made, so that the relay can tell them apart, and which came last. */
  calls: 0,
  /** For the tests: the plug is pulled. */
  isCut: false,
};
const counts: Counts = { max: 0, sent: 0, got: 0, over: 0 };

const addressOf = (code: string): string => `${location.origin.replace(/^http/, 'ws')}/relay/${code}`;

/** What a `CloseCode` means for us. All others are a connection that failed. */
function whyClosed(code: number): WhyClosed {
  if (code === (4001 satisfies CloseCode)) return 'full';
  if (code === (4010 satisfies CloseCode)) return 'moved';
  return 'server';
}

/** One room as this page sees it. It dials again by itself whenever the connection is lost, until `leave` or `end`. All moments are in ms. */
class Room {
  readonly code: string;
  /** The secret that makes you who you are here. */
  readonly key: string;
  /** The last war that the relay told of. */
  war: WarNews | null = null;
  /** Why the page gave up on this room. `quit` in net/session.ts writes it here. */
  why?: string;

  // ---- the connection ----
  private socket: WebSocket | null = null;
  /** The connection stands, and the relay has answered. */
  isUp = false;
  /** It was left, or ended. Nothing dials again. */
  private isClosed = false;
  /** Who waits for this call, the first: told how it went, with an error if it failed. Null for any other call, and once they have been told. */
  private entering: ((error?: Error) => void) | null = null;
  /** How many times in a row it has dialled in vain. */
  private failures = 0;
  /** When it last dialled. */
  private dialledAt = 0;
  /** When anything last came. */
  private heardAt = 0;
  /** Asks for a sign of life. */
  private pingTimer: Timer | null = null;
  /** Dials again. */
  private redialTimer: Timer | null = null;

  // ---- the people ----
  /** Who you are, or null until the relay has said it. */
  private me: PersonId | null = null;
  /** Your own presence, as the others are to see it. */
  private ownPresence: Presence = {};
  /** When it was last sent. */
  private presenceSentAt = 0;
  /** Sends it. Null when that is not planned. */
  private presenceTimer: Timer | null = null;
  /** Everyone else in the room. */
  private others = new Map<PersonId, Peer>();

  // ---- who listens ----
  private peersListeners: PeersListener[] = [];
  /** They are about to be told. */
  private isTelling = false;
  private wordListener: (word: Word) => void = () => {};
  private letterListener: (from: PersonId, text: string) => void = () => {};

  constructor(code: string, key: string) {
    this.code = code;
    this.key = key;
  }

  // ---- the connection --------------------------------------------------------------------

  /** Connects, unless it is over with this room. `entering`: who waits for it, if this is the first call. */
  dial(entering?: (error?: Error) => void): void {
    if (this.isClosed || line.isCut) return;
    this.entering = entering ?? null;
    const socket = new WebSocket(addressOf(this.code));
    this.socket = socket;
    line.calls++;
    const call = line.calls;
    this.dialledAt = milliseconds();
    const patience = entering ? FIRST_ANSWER_WITHIN : ANSWER_WITHIN;
    const tooLate = after(patience, () => this.hangUp(socket, 'server'));
    socket.onopen = () => {
      const hello: Hello = { hello: this.key, tab, n: call, p: this.ownPresence };
      socket.send(JSON.stringify(hello));
    };
    socket.onmessage = ({ data }) => {
      if (this.socket === socket) this.receive(socket, data, tooLate);
    };
    socket.onclose = ({ code }) => {
      cancel(tooLate);
      this.hangUp(socket, whyClosed(code));
    };
  }

  /** A connection is lost, or we give up on it. Dials again, unless it was the first call, or another page has taken our place. */
  private hangUp(socket: WebSocket, why: WhyClosed): void {
    if (this.socket !== socket) return;
    this.socket = null;
    cancel(this.pingTimer);
    this.isUp = false;
    try {
      socket.close();
    } catch {}
    if (this.entering) {
      this.isClosed = true;
      this.finishEntering(new Error(why));
    } else if (why === 'moved') this.end(why);
    else this.dialAgain();
  }

  /** Tells whoever waits for the first call how it went, once. */
  private finishEntering(error?: Error): void {
    const { entering } = this;
    this.entering = null;
    entering?.(error);
  }

  /** Dials again, after a wait that gets longer every time. */
  dialAgain(): void {
    if (this.isClosed) return;
    cancel(this.redialTimer);
    const wait = Math.min(REDIAL_AFTER_AT_MOST, REDIAL_AFTER * 2 ** this.failures);
    this.failures++;
    const spread = 1 - REDIAL_SPREAD / 2 + Math.random() * REDIAL_SPREAD;
    this.redialTimer = after(wait * spread, () => this.dial());
  }

  /** The phone is back, or has a network again: do not wait for a timer to find out where we stand. */
  wake(): void {
    if (this.isClosed || line.isCut) return;
    const { socket } = this;
    if (!socket) {
      this.failures = 0;
      cancel(this.redialTimer);
      return this.dial();
    }
    if (!this.isUp) {
      // This call began on a network that may be gone.
      if (this.me && milliseconds() - this.dialledAt > PROVE_WITHIN) {
        this.failures = 0;
        this.hangUp(socket, 'server');
      }
      return;
    }
    const askedAt = milliseconds();
    this.askForSign(socket);
    after(PROVE_WITHIN, () => {
      if (this.isUp && this.heardAt <= askedAt) this.hangUp(socket, 'server');
    });
  }

  /** Nothing has come for too long: gives up on this connection and dials again. */
  redial(): void {
    if (!this.isUp || !this.socket) return;
    this.failures = 0;
    this.hangUp(this.socket, 'server');
  }

  /** Seconds since anything came. */
  quiet(): number {
    return (milliseconds() - this.heardAt) / 1000;
  }

  /** Asks the relay to answer. If the connection is just closing, that will show soon enough. */
  private askForSign(socket: WebSocket): void {
    try {
      socket.send('ping');
    } catch {}
  }

  /** It is over with this room, and not because we left. */
  private end(why: WhyClosed): void {
    this.isClosed = true;
    cancel(this.pingTimer);
    cancel(this.redialTimer);
    for (const [, ended] of this.peersListeners) ended?.(why);
  }

  /** For the tests: the connection breaks. */
  breakLine(): void {
    this.socket?.close();
  }

  /** Out of the room, for good. */
  async leave(): Promise<void> {
    this.isClosed = true;
    cancel(this.pingTimer);
    cancel(this.redialTimer);
    cancel(this.presenceTimer);
    if (line.room === this) line.room = null;
    try {
      if (this.socket?.readyState === OPEN) {
        this.socket.send(JSON.stringify({ p: this.ownPresence } satisfies PageMessage));
        this.socket.close(1000 satisfies CloseCode);
      }
    } catch {}
  }

  // ---- what comes --------------------------------------------------------------------------

  /** Something has come. `tooLate`: the timer that gives up on this call if the relay does not answer. */
  private receive(socket: WebSocket, text: string, tooLate: Timer): void {
    this.heardAt = milliseconds();
    if (text === 'pong') return;
    // Trusted: the relay is ours, so its messages are taken to have the right shape. What it only passes on has types that say so (protocol.ts).
    let message: RelayMessage;
    try {
      message = JSON.parse(text);
    } catch {
      return;
    }
    counts.got++;
    if (message.from) return this.letterListener(message.from, message.m);
    if (message.you) {
      cancel(tooLate);
      this.welcome(socket, message);
    } else if (message.left) {
      // A goodbye stays to be read: it can arrive together with the leaving.
      if (!this.others.get(message.left)?.presence.bye) this.others.delete(message.left);
    } else if (message.id) {
      if (message.id !== this.me) this.others.set(message.id, this.peerFrom(message.id, message.p));
    } else {
      if (message.war) this.war = message.war;
      // `as`: whatever is left is about the war.
      return this.wordListener(message as WarMessage);
    }
    this.tellAboutPeers();
  }

  /** The relay has answered: we are in. */
  private welcome(socket: WebSocket, { you, here, war }: Welcome): void {
    this.me = you;
    this.failures = 0;
    this.others = new Map(here.map(([id, presence]) => [id, this.peerFrom(id, presence)]));
    this.war = war || null;
    cancel(this.pingTimer);
    this.isUp = true;
    this.sendPresenceSoon();
    this.wordListener({ up: 1, war });
    this.pingTimer = every(PING_EVERY, () => {
      if (milliseconds() - this.heardAt > DEAD_AFTER) this.hangUp(socket, 'server');
      else this.askForSign(socket);
    });
    this.finishEntering();
  }

  // ---- what we send --------------------------------------------------------------------------

  /** Sends a message, if we are connected. Returns whether it was sent. */
  private send(message: PageMessage | WarOrder): boolean {
    if (!this.isUp || this.socket?.readyState !== OPEN) return false;
    counts.sent++;
    this.socket.send(JSON.stringify(message));
    return true;
  }

  /** Lets the relay know that we are there. */
  ping(): void {
    if (this.isUp && this.socket?.readyState === OPEN) this.socket.send('ping');
  }

  /** Something for the clock of the war. Returns whether it was sent. */
  order(order: WarOrder): boolean {
    return this.send(order);
  }

  /** A letter to one person, up to 4 KB. Returns whether it was sent. */
  post(to: PersonId, text: Letter): boolean {
    return this.send({ to, m: text } satisfies LetterTo);
  }

  /** Changes what the others see of you. Fails if that gets too big. */
  async presence(patch: PresencePatch): Promise<void> {
    const next: Record<string, unknown> = { ...this.ownPresence };
    for (const [field, value] of Object.entries(patch)) {
      if (value === null) delete next[field];
      else next[field] = value;
    }
    const text = JSON.stringify(next);
    const size = new TextEncoder().encode(text).length;
    counts.max = Math.max(counts.max, size);
    if (size > LARGEST_PRESENCE) {
      counts.over++;
      throw new Error('invalid_argument');
    }
    this.ownPresence = JSON.parse(text);
    this.sendPresenceSoon();
    this.tellAboutPeers();
  }

  /** Sends our whole presence in a moment, once for all that changes until then. */
  private sendPresenceSoon(): void {
    if (this.presenceTimer !== null) return;
    const wait = Math.max(0, PRESENCE_EVERY - (milliseconds() - this.presenceSentAt));
    this.presenceTimer = after(wait, () => {
      this.presenceTimer = null;
      this.presenceSentAt = milliseconds();
      this.send({ p: this.ownPresence });
    });
  }

  // ---- who listens ----------------------------------------------------------------------------

  /** `listener` is told what the relay says about the war. There is one at a time. */
  onWords(listener: (word: Word) => void): void {
    this.wordListener = listener;
  }

  /** `listener` is given every letter. There is one at a time. */
  onPost(listener: (from: PersonId, text: string) => void): void {
    this.letterListener = listener;
  }

  /** `changed` is told who is there whenever that changes, and `ended` when the room is over. */
  onPeers(changed: PeersListener[0], ended?: PeersListener[1]): void {
    this.peersListeners.push([changed, ended]);
    this.tellAboutPeers();
  }

  /** Tells everyone who listens, a moment later and once for all that happens until then. */
  private tellAboutPeers(): void {
    if (this.isTelling) return;
    this.isTelling = true;
    after(TELL_AFTER, () => {
      this.isTelling = false;
      for (const [changed] of this.peersListeners) changed({ peers: this.peers() });
    });
  }

  /** Everyone in the room, this page first. Without a connection only this page, and nobody before the first. */
  peers(): Peer[] {
    if (!this.me) return [];
    return [this.peerFrom(this.me, this.ownPresence), ...(this.isUp ? this.others.values() : [])];
  }

  /**
   * Somebody with their presence as it arrived. Trusted: all but that it is an object. `HeardPresence` says what is looked at before it is used, and
   * what is not.
   */
  private peerFrom(id: PersonId, presence: unknown): Peer {
    return {
      peer: id,
      presence: presence && typeof presence === 'object' ? (presence as HeardPresence) : {},
      sameTab: id === this.me,
    };
  }
}

const api: RelayApi = {
  connected: () => (line.room ? line.room.isUp : true),
  join: (name, key = secret) =>
    new Promise((entered, failed) => {
      const room = new Room(name.slice(-CODE_LENGTH), key);
      line.room = room;
      room.dial((error) => {
        if (!error) return entered(room);
        if (line.room === room) line.room = null;
        failed(error);
      });
    }),
};

/** The server for online play. */
export const Relay = {
  /**
   * Resolves to the way into rooms, or to null if this copy of the game has no relay behind it. Fails if there was no telling: no network, or a server
   * in trouble.
   */
  async find(): Promise<RelayApi | null> {
    if (!/^https?:$/.test(location.protocol)) return null;
    const answer = await fetch('/relay', { cache: 'no-store', signal: AbortSignal.timeout(FIND_WITHIN) });
    if (answer.status === 429 || answer.status >= 500) throw new Error('server');
    try {
      return answer.ok && (await answer.json()).relay ? api : null;
    } catch {
      return null;
    }
  },
  /** Counts for the tests. */
  stats: counts,
  /** For tests: pulls the plug, or puts it back. */
  cut(isCut: boolean): void {
    line.isCut = isCut;
    if (isCut) line.room?.breakLine();
    else line.room?.dialAgain();
  },
};

addEventListener('online', () => line.room?.wake());
document.addEventListener('visibilitychange', () => {
  if (!document.hidden) line.room?.wake();
});
