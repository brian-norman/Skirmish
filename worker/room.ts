// What happens in one room: who is in it, what they say to each other, and the war they are in. The clock of that war is in war.ts.
import { DurableObject } from 'cloudflare:workers';
import type {
  CloseCode,
  PersonId,
  RelayMessage,
  Seat,
  SyncRequest,
  Unchecked,
  WarBegins,
  Welcome,
} from '../src/protocol.ts';
import { isInteger } from './checks.ts';
import { Claims } from './claims.ts';
import type { Message } from './messages.ts';
import {
  isHello,
  isLetter,
  isPresence,
  isSecret,
  isTooLong,
  isWarOrder,
  parseMessage,
  personIdOf,
} from './messages.ts';
import type { Allowance } from './rate-limit.ts';
import { countMessage, fullAllowance } from './rate-limit.ts';
import type { Attachment, Env, Present } from './types.ts';
import { AWAY, TURN, War } from './war.ts';

/** Eight players, and room for latecomers to be told it is full. */
const MOST_PEOPLE = 12;
/** After this long without a sign from a connection, in ms, it is closed. */
const QUIET = 25000;
/** How often to look for such connections, in ms. */
const SWEEP_EVERY = 5000;
/** How long to wait for everyone to say what they have of a forgotten war, in ms. */
const WAIT_FOR_CLAIMS = 1500;
/** How many letters of the name of a page to keep. */
const LONGEST_TAB = 20;

/** Can something still be sent? */
const isOpen = (socket: WebSocket): boolean => socket.readyState === 1;

/** What the room remembers with a connection. */
const attachmentOf = (socket: WebSocket): Attachment | null => socket.deserializeAttachment();

/** Whoever has an id said hello, and then all the rest is there too. */
const isPresent = (attachment: Attachment | null): attachment is Present => Boolean(attachment?.id);

/** Sends a text. A connection that is just closing cannot take it, which `disconnect` sees to. */
function sendText(socket: WebSocket, text: string): void {
  try {
    socket.send(text);
  } catch {}
}
const send = (socket: WebSocket, message: RelayMessage): void => sendText(socket, JSON.stringify(message));

/** Closes a connection, unless it is closed already. */
function close(socket: WebSocket, code: CloseCode, reason: string): void {
  try {
    socket.close(code, reason);
  } catch {}
}

/**
 * One room: the people connected to it, and the war they are in. Connections outlive it, as Cloudflare puts it to sleep when nothing happens and
 * makes a new one when something does. So who somebody is stays with their connection (`Attachment`), and everything below may be gone at any time.
 */
export class Room extends DurableObject<Env> {
  /** How much each connection may still send. */
  private readonly allowances = new WeakMap<WebSocket, Allowance>();
  /** When it last looked for connections that went quiet, in ms. */
  private lastSweep = 0;
  /** The war, also when it is over. Null before the first, and once it was forgotten. */
  private war: War | null = null;
  /** Goes off at the next turn. Null while the clock stands still. */
  private timer: ReturnType<typeof setTimeout> | null = null;
  /** Who follows the war, and from which seat. */
  private readonly followers = new Map<WebSocket, Seat>();
  /** What people say they have of a war that was forgotten. */
  private readonly claims = new Claims<WebSocket>();
  /** Goes off when one of them is picked. */
  private claimTimer: ReturnType<typeof setTimeout> | null = null;

  constructor(ctx: DurableObjectState, env: Env) {
    super(ctx, env);
    // Answered without waking the room.
    ctx.setWebSocketAutoResponse(new WebSocketRequestResponsePair('ping', 'pong'));
  }

  // ---- connections ---------------------------------------------------------------------

  /** Lets somebody in. The answer is their end of the connection. */
  async fetch(): Promise<Response> {
    const [client, server] = Object.values(new WebSocketPair());
    this.ctx.acceptWebSocket(server);
    server.serializeAttachment({ born: Date.now() } satisfies Attachment);
    return new Response(null, { status: 101, webSocket: client });
  }

  /** Cloudflare calls this for every message but `ping`. It can be anything, from anybody. */
  async webSocketMessage(socket: WebSocket, text: string | ArrayBuffer): Promise<void> {
    if (typeof text !== 'string' || isTooLong(text) || !this.maySend(socket)) return;
    const message = parseMessage(text);
    if (!message) return;

    const attachment: Partial<Attachment> = attachmentOf(socket) ?? {};
    if (isHello(message)) return this.welcome(socket, attachment, message);
    const { id } = attachment;
    if (!id) return;
    if (isLetter(message)) return this.passOn(socket, id, message.to, message.m);
    if (isWarOrder(message)) return this.takeWarOrder(socket, id, message);
    this.showPresence(socket, { ...attachment, id }, message.p);
  }

  /** Cloudflare calls this when a page has hung up. */
  async webSocketClose(socket: WebSocket): Promise<void> {
    this.disconnect(socket, 1000, '');
  }

  /** Cloudflare calls this when a connection failed. */
  async webSocketError(socket: WebSocket): Promise<void> {
    this.disconnect(socket, 1011, '');
  }

  /** May this connection send one more message? Closes it if it sends far too many. */
  private maySend(socket: WebSocket): boolean {
    const now = Date.now();
    const allowance = this.allowances.get(socket) ?? fullAllowance(now);
    this.allowances.set(socket, allowance);
    const verdict = countMessage(allowance, now);
    if (verdict === 'flood') socket.close(4008 satisfies CloseCode, 'flood');
    return verdict === 'accept';
  }

  /** Lets go of phones that went to sleep without saying goodbye. */
  private sweep(): void {
    const now = Date.now();
    if (now - this.lastSweep < SWEEP_EVERY) return;
    this.lastSweep = now;
    for (const socket of this.ctx.getWebSockets()) {
      const attachment = attachmentOf(socket);
      const lastPing = this.ctx.getWebSocketAutoResponseTimestamp(socket)?.getTime() ?? 0;
      const lastSign = Math.max(lastPing, attachment?.seen ?? 0, attachment?.born ?? 0);
      if (now - lastSign > QUIET) this.disconnect(socket, 4009, 'quiet');
    }
  }

  /** Somebody's connection is over: closes it, and tells the others. */
  private disconnect(socket: WebSocket, code: CloseCode, reason: string): void {
    this.stopFollowing(socket);
    const attachment = attachmentOf(socket);
    if (isPresent(attachment)) {
      socket.serializeAttachment({ ...attachment, id: null } satisfies Attachment);
      this.tellOthers(socket, { left: attachment.id });
    }
    close(socket, code, reason);
  }

  /** Forgets that a connection had anything to do with the war. */
  private stopFollowing(socket: WebSocket): void {
    this.followers.delete(socket);
    this.claims.delete(socket);
  }

  // ---- people --------------------------------------------------------------------------

  /** Everybody else who is connected and said hello. */
  private othersThan(socket: WebSocket): [WebSocket, Present][] {
    const others: [WebSocket, Present][] = [];
    for (const other of this.ctx.getWebSockets()) {
      if (other === socket || !isOpen(other)) continue;
      const attachment = attachmentOf(other);
      if (isPresent(attachment)) others.push([other, attachment]);
    }
    return others;
  }

  /** Says something to everybody else. */
  private tellOthers(socket: WebSocket, message: RelayMessage): void {
    const text = JSON.stringify(message);
    for (const [other] of this.othersThan(socket)) sendText(other, text);
  }

  /** Somebody says hello. Nothing else in their message has been looked at. `attachment` is from before that. */
  private async welcome(
    socket: WebSocket,
    attachment: Partial<Attachment>,
    message: Message & { hello: string },
  ): Promise<void> {
    if (attachment.id || !isSecret(message.hello)) return;
    const id = await personIdOf(message.hello);
    // They said hello twice at once, or are gone meanwhile.
    if (attachmentOf(socket)?.id || !isOpen(socket)) return;

    const tab = typeof message.tab === 'string' ? message.tab.slice(0, LONGEST_TAB) : '';
    const call = isInteger(message.n) ? message.n : 0;
    if (this.hasNewerCall(socket, id, tab, call)) {
      socket.close(4011 satisfies CloseCode, 'late');
      return;
    }
    this.sweep();
    this.closeOlderConnections(socket, id);

    const others = this.othersThan(socket);
    const isPlayer = this.war?.seats.includes(id);
    if (others.length >= MOST_PEOPLE && !isPlayer) {
      socket.close(4001 satisfies CloseCode, 'full');
      return;
    }
    const presence = isPresence(message.p) ? message.p : {};
    const now = Date.now();
    socket.serializeAttachment({ ...attachment, id, tab, n: call, p: presence, seen: now });
    const here = others.map(([, other]): Welcome['here'][number] => [other.id, other.p]);
    // Without the catch of `send`: whoever cannot take this is not announced to the others.
    socket.send(JSON.stringify({ you: id, here, ...this.warNewsFor(id) } satisfies Welcome));
    // Whoever calls again brings their state along, so nobody sees them without a name for a moment.
    this.tellOthers(socket, { id, p: presence });
  }

  /** Is this a call that the page gave up on, arriving after the one it made instead? */
  private hasNewerCall(socket: WebSocket, id: PersonId, tab: string, call: number): boolean {
    if (!tab) return false;
    return this.othersThan(socket).some(
      ([, other]) => other.id === id && other.tab === tab && other.n > call,
    );
  }

  /** The same person has a new connection. The others need not know. */
  private closeOlderConnections(socket: WebSocket, id: PersonId): void {
    for (const [other, attachment] of this.othersThan(socket)) {
      if (attachment.id !== id) continue;
      this.stopFollowing(other);
      other.serializeAttachment({ ...attachment, id: null } satisfies Attachment);
      close(other, 4010, 'moved');
    }
  }

  /** Passes a letter on to one person in the room. */
  private passOn(socket: WebSocket, from: PersonId, to: PersonId, letter: string): void {
    const receiver = this.othersThan(socket).find(([, other]) => other.id === to);
    if (receiver) send(receiver[0], { from, m: letter });
  }

  /** Somebody's presence has changed. The new one has not been looked at. */
  private showPresence(
    socket: WebSocket,
    attachment: Partial<Attachment> & { id: PersonId },
    presence: unknown,
  ): void {
    if (!isPresence(presence)) return;
    socket.serializeAttachment({ ...attachment, p: presence, seen: Date.now() });
    this.tellOthers(socket, { id: attachment.id, p: presence });
    this.sweep();
    if (presence.bye) this.leaveWar(socket, attachment.id);
  }

  /** Somebody left on purpose: no need to wait until the computer plays for them. */
  private leaveWar(socket: WebSocket, id: PersonId): void {
    const war = this.war;
    const seat = war?.seats.indexOf(id) ?? -1;
    if (!war || seat < 0) return;
    this.followers.delete(socket);
    war.heard[seat] = -Infinity;
    war.leave(seat);
  }

  // ---- the war -------------------------------------------------------------------------
  // What pages send here and what they get is in src/protocol.ts: `WarOrder` and `WarMessage`.

  /** Is anybody following the war? */
  private isFollowed(): boolean {
    return [...this.followers.keys()].some(isOpen);
  }

  /**
   * Only the players know that a war has ended. Once all who are there say so, it makes room for the next one, but is kept until then for whoever
   * still has to catch up.
   */
  private isWarOver(): boolean {
    const war = this.war;
    if (!war || war.over.size === 0) return false;
    const now = Date.now();
    return [...this.followers].every(
      ([socket, seat]) => !isOpen(socket) || war.over.has(seat) || now - war.heard[seat] > AWAY,
    );
  }

  /** What somebody who comes in should know about the war. */
  private warNewsFor(id: PersonId): Partial<WarBegins> {
    const war = this.war;
    if (!war || this.isWarOver()) return {};
    const isPlayer = war.seats.includes(id);
    if (!isPlayer && !this.isFollowed()) return {};
    return { war: { w: war.id, by: war.openedBy, go: isPlayer ? war.settings : null } };
  }

  /** A `WarOrder` of somebody. Nothing in it has been looked at. */
  private takeWarOrder(socket: WebSocket, id: PersonId, order: Message): void {
    if (order.open) return this.openWar(socket, id, order.open);
    if (order.sync) return this.follow(socket, id, order.sync);

    const war = this.war;
    const seat = this.followers.get(socket);
    if (seat === undefined || !war) return send(socket, { none: 1 });
    war.heard[seat] = Date.now();
    this.startClock(war);
    if (order.over) war.over.add(seat);
    else if (order.a !== undefined) war.over.delete(seat);
    if (Array.isArray(order.c)) war.command(seat, order.c[0], order.c[1]);
    if (order.me) war.back(seat);
    if (Array.isArray(order.k)) this.compareMark(war, seat, order.k);
  }

  /** Begins a war, or goes on with one that was forgotten. */
  private openWar(socket: WebSocket, id: PersonId, open: unknown): void {
    if (!War.good(open, id)) return;
    if (this.war && this.isFollowed() && !this.isWarOver()) {
      return send(socket, this.war.id === open.w ? { old: 1 } : { no: 1 });
    }
    const hasBegunBefore = (open.turn ?? 0) > 0 || this.claims.includeWar(open.w);
    const war = new War(open, id, Date.now());
    this.war = war;
    this.followers.clear();
    const claims = this.claims.takeAll();
    if (this.timer !== null) clearTimeout(this.timer);
    this.timer = null;
    this.scheduleTurn(war);
    if (!hasBegunBefore) return this.announceWar(id);
    this.follow(socket, id, { era: war.era, at: war.turn });
    for (const [other, claim] of claims) {
      if (other !== socket) this.follow(other, claim.id, claim);
    }
  }

  /** Tells everyone in the room, whoever opened the war included, what that person has to know about it. */
  private announceWar(openedBy: PersonId): void {
    const news = JSON.stringify(this.warNewsFor(openedBy));
    for (const socket of this.ctx.getWebSockets()) {
      if (isOpen(socket) && isPresent(attachmentOf(socket))) sendText(socket, news);
    }
  }

  /** Somebody wants to follow the war. Nothing in their request has been looked at, unless it comes from this room itself. */
  private follow(socket: WebSocket, id: PersonId, request: Unchecked<SyncRequest>): void {
    const war = this.war;
    if (!war) return this.claimForgottenWar(socket, id, request);
    const seat = war.seats.indexOf(id);
    const isOtherWar = request.w !== undefined && request.w !== war.id;
    if (isOtherWar || seat < 0) return send(socket, { no: 1 });
    const { at } = request;
    if (!war.fits(request.era, at)) return send(socket, { old: 1 });
    if (war.isFarBehind(at) && this.isFollowed()) return send(socket, { old: 1 });

    war.heard[seat] = Date.now();
    for (const marks of war.marks.values()) marks.delete(seat);
    this.followers.set(socket, seat);
    this.startClock(war);
    send(socket, { sync: war.since(at) });
  }

  /** Somebody asks for a war that was forgotten, and says what they have of it. */
  private claimForgottenWar(socket: WebSocket, id: PersonId, request: Unchecked<SyncRequest>): void {
    if (typeof request.w !== 'string') return;
    this.claims.add(socket, id, request);
    if (this.claims.areAtLeast(request.n)) return this.askForWar();
    this.claimTimer ??= setTimeout(() => this.askForWar(), WAIT_FOR_CLAIMS);
  }

  /** Asks whoever has the most of a forgotten war to open it again. */
  private askForWar(): void {
    if (this.claimTimer !== null) clearTimeout(this.claimTimer);
    this.claimTimer = null;
    if (this.war) return;
    const opener = this.claims.takeOpener(isOpen);
    if (opener) send(opener.connection, { need: opener.neededFrom });
  }

  /** Compares the fingerprint of somebody's copy with the others'. Whoever is out of step no longer follows, and is told who is not. */
  private compareMark(war: War, seat: Seat, [turn, mark]: unknown[]): void {
    const voters = [...this.followers.values()].filter((follower) => !war.gone.has(follower)).length;
    const drift = war.mark(seat, turn, mark, voters);
    if (!drift) return;
    const news: RelayMessage = { off: war.seats[drift.good] };
    for (const [socket, follower] of this.followers) {
      if (!drift.off.includes(follower)) continue;
      this.followers.delete(socket);
      send(socket, news);
    }
  }

  // ---- its clock -----------------------------------------------------------------------
  // It only runs while somebody is there, as a room with a timer costs the owner time.

  /** Lets the clock go on if it stands still. */
  private startClock(war: War): void {
    if (this.timer !== null) return;
    war.wake(Date.now());
    this.scheduleTurn(war);
  }

  /**
   * Waits for the next turn. Each wait is set by when that is due: a plain interval of the same length drifts past it, and then turns come in
   * pairs.
   */
  private scheduleTurn(war: War): void {
    const wait = Math.min(TURN, Math.max(1, war.nextTurnAt - Date.now()));
    this.timer = setTimeout(() => this.giveOutTurns(war), wait);
  }

  /** Sends the turns that are due to everyone who follows the war. The clock stops when nobody is there. */
  private giveOutTurns(war: War): void {
    this.timer = null;
    const turns = war.due(Date.now());
    if (!turns) return;
    this.scheduleTurn(war);
    this.sweep();
    for (const turn of turns) {
      const text = JSON.stringify(turn);
      for (const socket of this.followers.keys()) sendText(socket, text);
    }
  }
}
