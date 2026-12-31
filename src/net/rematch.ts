// The same people once more, in the same room and with the same settings. The first who asks is the host, whoever that was before.
import { cleanName } from './checks.ts';
import { seconds } from './clock.ts';
import { VERSION } from './limits.ts';
import { leadingHost, peopleChanged } from './lobby.ts';
import { allowOpening, lobby } from './lobby-state.ts';
import { emptyOutbox } from './outbox.ts';
import { peers, self, session, show, warInPlay } from './session.ts';
import type { Profile } from './types.ts';
import { seatOf } from './war.ts';

/** After a war: into the lobby for the same again. Returns false if the war is not over, or the room is gone. */
export function rematch(me: Profile): boolean {
  const war = warInPlay();
  const { room, relay } = session;
  if (!war?.s || war.s.over === null || !room || !relay?.connected()) return false;
  // The relay begins no other war while somebody is still in this one.
  room.order({ a: war.at, over: 1 });
  const { settings, seat } = war;
  const { seats, bots, level, mode } = settings;
  const [, ownColor, , ownSide] = seats[seat];
  session.war = null;
  session.phase = 'lobby';
  emptyOutbox();

  lobby.previousWar = { id: war.id, seats: seats.map(([id]) => id) };
  lobby.view = null;
  lobby.lastTold = '';
  allowOpening();
  lobby.order = [];
  lobby.me = { ...me, color: ownColor };
  lobby.options = { bots, level, mode, want: bots };
  lobby.ownSide = mode === 'sides' ? ownSide : null;
  lobby.sides = new Map(seats.map(([id, , , side]) => [id, side]));
  const host = leadingHost();
  lobby.isHost = !host;
  lobby.hostId = host ? host.peer : self();
  lobby.hostSeenAt = seconds();
  show({
    v: VERSION,
    name: cleanName(lobby.me.name),
    color: ownColor,
    side: lobby.ownSide,
    again: 1,
    lead: null,
    set: null,
  });
  peopleChanged();
  return true;
}

/** The names of those who want a rematch, once the war is over. */
export function namesOfAsking(): string[] {
  const war = warInPlay();
  if (!war?.s || war.s.over === null) return [];
  return peers()
    .filter(({ peer, presence, sameTab }) => {
      const isAsking = presence.again && presence.v === VERSION && !presence.bye;
      return !sameTab && isAsking && seatOf(war, peer) >= 0;
    })
    .map(({ presence }) => cleanName(presence.name) || 'Someone');
}
