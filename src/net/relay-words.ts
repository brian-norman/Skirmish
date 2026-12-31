// What the relay says about a war, and what we do about it.
import type { WarNews, WarSettings } from '../protocol.ts';
import type { Room, Word } from '../relay-client.ts';
import { wholeNumberOr } from './checks.ts';
import { openingOf } from './copy.ts';
import { beginWar, openAgainSoon } from './lobby.ts';
import { lobby } from './lobby-state.ts';
import { discardCopy } from './rescue.ts';
import { quit, session, warInPlay } from './session.ts';
import { isPlayable, warIdOf } from './settings.ts';
import { catchUp, takeTurn } from './turns.ts';
import type { OnlineWar } from './types.ts';
import { loseTouch } from './war.ts';

/** The relay has said something in the room we are in. */
export function readWord(room: Room, word: Word): void {
  if (session.phase === 'lobby') return readInLobby(word);
  const war = warInPlay();
  if (war) readInWar(war, room, word);
}

/** In the lobby all that counts is whether the war has begun. */
function readInLobby(word: Word): void {
  if (word.no && openAgainSoon()) return;
  if (!word.war) return;
  const settings = settingsOfOurs(word.war);
  if (settings) beginWar(settings);
}

/**
 * The settings of a war that has begun, if it is the one that this lobby has been waiting for: one that can be played, not the one before, and opened
 * by the host, or by somebody else in it whom we have seen here, as another may have become host meanwhile.
 */
function settingsOfOurs({ by, go }: WarNews): WarSettings | null {
  if (!isPlayable(go) || warIdOf(go) === lobby.previousWar?.id) return null;
  if (by === lobby.hostId) return go;
  const isInWar = go.seats.some(([id]) => id === by);
  const isInLobby = lobby.view?.seats.some(([id]) => id === by);
  return isInWar && isInLobby ? go : null;
}

/** In the war. */
function readInWar(war: OnlineWar, room: Room, word: Word): void {
  if (word.up) {
    // A new connection knows nothing about us yet.
    loseTouch(war);
  } else if (word.t) {
    takeTurn(war, word);
  } else if (word.sync) {
    catchUp(war, room, word.sync);
  } else if (word.none) {
    if (war.live) loseTouch(war);
  } else if (word.old) {
    if (!war.back) discardCopy(war);
  } else if (word.off) {
    console.warn('Skirmish: seat', war.seat, 'drifted at turn', war.mark?.[0]);
    discardCopy(war, word.off);
  } else if (word.need !== undefined) {
    if (!war.back) room.order({ open: openingOf(war, wholeNumberOr(word.need, 0, war.recv, war.recv)) });
  } else if (word.no) {
    // Once it has ended, the others may have begun another.
    if (!war.endedAt) quit(war.returning ? 'nobody' : 'over');
  }
}
