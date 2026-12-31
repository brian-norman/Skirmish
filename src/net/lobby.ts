// Before the war: who is in, on which side and in which colour, and how many computers. The host works it out and shows it to everyone, and the
// others show what they would like. All of it rides on presence (relay-client.ts), which always delivers the latest value.
import type {
  HeardPresence,
  HeardSettings,
  Mode,
  PersonId,
  Presence,
  SeatRow,
  WarSettings,
} from '../protocol.ts';
import type { Peer } from '../relay-client.ts';
import type { TeamId } from '../sim/types.ts';
import { cleanName, isWholeNumber, wholeNumberOr } from './checks.ts';
import { after, seconds } from './clock.ts';
import { COLORS, MODES, SEATS, VERSION } from './limits.ts';
import { allowOpening, lobby } from './lobby-state.ts';
import { callbacks, peers, quit, self, session, show } from './session.ts';
import { isFair, peopleIn, smallerSide, teamsOf, warIdOf } from './settings.ts';
import type { Options, Profile } from './types.ts';
import { newWar } from './war.ts';

/** How long to wait for the relay before asking it once more to begin, in seconds. */
const OPEN_AGAIN_AFTER = 3;
/** For how long after start was pressed to go on asking, in seconds, while somebody is still in the war before. */
const KEEP_ASKING = 15;
/** And how often, in ms. */
const ASK_EVERY = 1000;
/** Seeds are smaller than this. */
const SEEDS = 1e9;

// ---- who leads -----------------------------------------------------------------------

/**
 * Who is host of the room, as far as presence shows. After a war the first who asks for a rematch is, whoever that was before. If two ask at once,
 * both see it, and the earlier seat of the war before it stays host.
 */
export function leadingHost(): Peer | undefined {
  const seatBefore = ({ peer }: Peer) => {
    const seat = lobby.previousWar ? lobby.previousWar.seats.indexOf(peer) : -1;
    return seat < 0 ? SEATS : seat;
  };
  return peers()
    .filter(({ presence }) => presence.lead && presence.set?.seats && !presence.bye)
    .sort((a, b) => seatBefore(a) - seatBefore(b))[0];
}

/** Someone came, went or changed something. */
export function peopleChanged(): void {
  if (!session.room || session.phase !== 'lobby') return;
  const host = leadingHost();
  if (lobby.isHost) {
    if (!lobby.previousWar || !host || host.peer === self()) return arrangeLobby();
    // Somebody asked for the rematch at the same moment.
    lobby.isHost = false;
    lobby.lastTold = '';
    show({ lead: null, set: null });
  }
  followHost(host);
}

// ---- as host -------------------------------------------------------------------------

/** Works out who sits where and what is played, and shows it to everyone if anything is new. */
export function arrangeLobby(): void {
  const here = peers().filter(({ presence }) => !presence.bye);
  const me = self();
  if (!me) return;
  arrangeOrder(here, me);
  const outdated = here.find(
    ({ peer, presence }) => peer !== me && presence.name !== undefined && presence.v !== VERSION,
  );
  const seats = seatEveryone(here, me);
  for (const id of lobby.sides.keys()) if (!lobby.order.includes(id)) lobby.sides.delete(id);

  const { options } = lobby;
  const fewestBots = seats.length < 2 || options.mode === 'coop' ? 1 : 0;
  options.bots = Math.min(SEATS - seats.length, Math.max(fewestBots, options.want ?? options.bots));
  const presence: Presence = {
    v: VERSION,
    lead: 1,
    name: cleanName(lobby.me.name),
    color: lobby.me.color,
    set: { seats, bots: options.bots, level: options.level, mode: options.mode },
  };
  const told = JSON.stringify([presence, outdated]);
  if (told === lobby.lastTold) return;
  lobby.lastTold = told;
  show(presence);
  const stale = outdated ? cleanName(outdated.presence.name) || 'Someone' : '';
  lobby.view = { seats, ...options, stale };
  callbacks.change();
}

/** Whoever has left loses their place, and whoever has come gets the next one. We are always in, and usually first. */
function arrangeOrder(here: Peer[], me: PersonId): void {
  lobby.order = lobby.order.filter((id) => here.some(({ peer }) => peer === id));
  if (!lobby.order.includes(me)) lobby.order.unshift(me);
  for (const { peer, presence } of here) {
    const isNew = !lobby.order.includes(peer) && lobby.order.length < SEATS;
    if (isNew && wantsSeat(peer, presence)) lobby.order.push(peer);
  }
}

/** Has this person said who they are, with the same copy of the game, and do they want to play? */
const wantsSeat = (id: PersonId, presence: HeardPresence): boolean =>
  presence.name !== undefined &&
  presence.v === VERSION &&
  (Boolean(presence.again) || !lobby.previousWar?.seats.includes(id));

/** A row for everyone who has a seat. If two would like the same colour, the later one gets the next that is free. */
function seatEveryone(here: Peer[], me: PersonId): SeatRow[] {
  const usedColors = new Set<number>();
  return lobby.order.map((id): SeatRow => {
    // `!`: `arrangeOrder` has just made sure of it.
    const wishes: HeardPresence = id === me ? lobby.me : here.find(({ peer }) => peer === id)!.presence;
    let color = wholeNumberOr(wishes.color, 0, COLORS - 1, 0);
    while (usedColors.has(color)) color = (color + 1) % COLORS;
    usedColors.add(color);
    const name = cleanName(wishes.name) || `Player ${lobby.order.indexOf(id) + 1}`;
    return [id, color, name, sideOf(id, id === me ? lobby.ownSide : wishes.side)];
  });
}

/** The side somebody is on. Whoever has not picked one joins the smaller, and stays there. */
function sideOf(id: PersonId, asked: unknown): TeamId {
  const side = isWholeNumber(asked, 0, 1)
    ? asked
    : (lobby.sides.get(id) ?? smallerSide([...lobby.sides.values()]));
  lobby.sides.set(id, side);
  return side;
}

/** The host changes what is played. */
export function setup(changes: Partial<Options>): void {
  if ('bots' in changes) lobby.options.want = undefined;
  Object.assign(lobby.options, changes);
  if (lobby.isHost && session.phase === 'lobby') arrangeLobby();
}

// ---- as guest ------------------------------------------------------------------------

/** Shows the lobby as its host has set it up, and leaves if they have left or begun without us. `host`: who leads by what presence shows. */
function followHost(host: Peer | undefined): void {
  const presenceOfHost = () => peers().find(({ peer }) => peer === lobby.hostId)?.presence;
  if (host && (lobby.previousWar || !presenceOfHost()?.lead)) lobby.hostId = host.peer;
  const presence = presenceOfHost();
  if (!presence) return callbacks.change();
  lobby.hostSeenAt = seconds();
  if (presence.bye) return quit('host');
  // Without us: we were out of touch just then.
  if (presence.set?.closed) return quit('started');
  if (!presence.set?.seats) return;
  showSettings(presence.set, presence.set.seats);
  callbacks.change();
}

/**
 * Takes over what the host's page says.
 * Trusted: that `rows` is a list, that ids are texts, and that `level` can be made one. Otherwise this throws, or the page is given something else.
 */
function showSettings(settings: HeardSettings, rows: unknown[][]): void {
  const { mode, bots, level } = settings;
  lobby.view = {
    seats: rows
      .filter((row) => Array.isArray(row))
      .slice(0, SEATS)
      .map(([id, color, name, side]): SeatRow => [
        id as PersonId,
        wholeNumberOr(color, 0, COLORS - 1, 0),
        cleanName(name),
        wholeNumberOr(side, 0, 1, 0),
      ]),
    mode: MODES.includes(mode as Mode) ? (mode as Mode) : 'free',
    bots: wholeNumberOr(bots, 0, SEATS - 1, 0),
    level: String(level),
  };
}

// ---- as either -----------------------------------------------------------------------

/** We go by another name or colour. */
export function setProfile(me: Profile): void {
  lobby.me = me;
  if (session.phase !== 'lobby') return;
  if (lobby.isHost) arrangeLobby();
  else show({ name: cleanName(me.name), color: me.color });
}

/** We want to be on this side. */
export function pickSide(side: TeamId): void {
  lobby.ownSide = side;
  if (session.phase !== 'lobby') return;
  if (lobby.isHost) arrangeLobby();
  else show({ side });
}

// ---- into the war --------------------------------------------------------------------

/** The host presses start. The war begins for everyone, this page too, when the relay says so. */
export function start(): void {
  if (!mayOpen()) return;
  lobby.startPressedAt = seconds();
  openWar();
}

/** As host: may the relay be asked to begin? Not if it was a moment ago. */
const mayOpen = (): boolean =>
  lobby.isHost && session.phase === 'lobby' && seconds() - lobby.openedAt >= OPEN_AGAIN_AFTER;

/** Asks the relay to begin with the lobby as it is, if there is somebody to fight. */
function openWar(): void {
  arrangeLobby();
  const { view, options } = lobby;
  if (!session.room || !view || !isFair(view)) return;
  const settings: WarSettings = {
    seed: crypto.getRandomValues(new Uint32Array(1))[0] % SEEDS,
    seats: view.seats,
    bots: view.bots,
    level: options.level,
    mode: view.mode,
  };
  const seats = settings.seats.map(([id]) => id);
  const wasSent = session.room.order({ open: { w: warIdOf(settings), go: settings, seats } });
  if (wasSent) lobby.openedAt = seconds();
}

/** The relay would not begin: somebody is still playing the last moments of the war before. Asks again for a while. Returns whether it does. */
export function openAgainSoon(): boolean {
  if (!lobby.isHost || seconds() - lobby.startPressedAt >= KEEP_ASKING) return false;
  allowOpening();
  after(ASK_EVERY, () => {
    if (mayOpen()) openWar();
  });
  return true;
}

/** The war begins. */
export function beginWar(settings: WarSettings): void {
  const seat = settings.seats.findIndex(([id]) => id === self());
  if (seat < 0) return quit('started');
  lobby.previousWar = null;
  lobby.options.want = undefined;
  show(lobby.isHost ? { again: null, set: { closed: 1 } } : { again: null });
  session.war = newWar(settings, seat);
  session.phase = 'play';
  const { seed, level, bots } = settings;
  callbacks.start({ seat, seed, level, bots, teams: teamsOf(settings), seats: peopleIn(settings) });
}
