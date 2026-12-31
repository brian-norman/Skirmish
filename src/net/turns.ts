// The turns of the war as they come in, and our own commands on their way into one.
import type { CatchUp, HeardCommand, Seat, TurnNews } from '../protocol.ts';
import type { Room } from '../relay-client.ts';
import type { Command } from '../sim/types.ts';
import { lettersIn } from './checks.ts';
import { seconds } from './clock.ts';
import { callbacks } from './session.ts';
import type { OnlineWar } from './types.ts';
import { PATIENCE, seatOf, seatsIn, showWar } from './war.ts';

/** When the log has more commands than this, the oldest are dropped. */
const LONGEST_LOG = 800;
/** The commands of so many turns are kept even then, for somebody who opens the war again. */
const TURNS_TO_KEEP = 600;
/** The longest command that can be sent, in letters. */
const LONGEST_COMMAND = 3800;
/** With more commands than this waiting for their turn, no other is taken. */
const LONGEST_QUEUE = 40;
/** How many of them to send again at once. */
const RESEND_AT_ONCE = 20;

/** The computer took a seat over, or gave it back. Our own is no news to the page, which sees it in the war itself. */
function noteTakeOver(war: OnlineWar, seat: Seat, isGone: boolean): void {
  if (isGone) war.gone.add(seat);
  else war.gone.delete(seat);
  if (seat !== war.seat) {
    callbacks.seat(seat, isGone);
  } else if (isGone) {
    war.q = [];
    war.lastNumber = war.done[seat];
  }
}

/** Notes a command that has its turn. */
function noteCommand(war: OnlineWar, seat: Seat, command: HeardCommand): void {
  war.log.push([war.recv, seat, command]);
  const kind = command[0];
  if (kind === 'ai' || kind === 'me') return noteTakeOver(war, seat, kind === 'ai');
  war.done[seat]++;
  if (seat === war.seat) war.q = war.q.filter(([number]) => number > war.done[seat]);
}

/** Drops the oldest commands of a log that got too long, but none that have not been played. */
function shortenLog(war: OnlineWar): void {
  if (war.log.length <= LONGEST_LOG) return;
  war.floor = Math.max(war.floor, Math.min(war.at, war.recv - TURNS_TO_KEEP));
  war.log = war.log.filter(([turn]) => turn > war.floor);
}

/** A turn has come. If it is not the next one we missed something, and stop listening until we have asked for that. */
export function takeTurn(war: OnlineWar, news: TurnNews): void {
  if (!war.live) return;
  if (news.t !== war.recv + 1) {
    war.live = false;
    return;
  }
  war.recv = news.t;
  war.lastTurnAt = seconds();
  war.patience = PATIENCE;
  for (const [seat, command] of news.l || []) noteCommand(war, seat, command);
  shortenLog(war);
}

/** Everything we missed, and from now on every turn as it comes. */
export function catchUp(war: OnlineWar, room: Room, missed: CatchUp): void {
  // Without a copy that is any use there is nothing to go on from.
  if (war.back && !war.back.isReopening) return;
  // Another war, or one opened by somebody who is not in it.
  if (missed.w !== war.id || seatOf(war, missed.by) < 0) return;
  // An answer to an earlier question.
  if (missed.from > war.recv || missed.turn < war.recv) return;

  war.log = war.log.concat(missed.log.filter(([turn]) => turn > war.recv));
  war.recv = missed.turn;
  war.done = missed.done;
  war.gone = seatsIn(war, missed.gone);
  war.eras = missed.eras;
  war.live = true;
  war.back = null;
  war.lastTurnAt = seconds();
  renumberQueue(war);
  sendQueue(war, room);
  // `!`: whoever comes back begins with a copy of the war, or asks for one, and then `war.back` is set until it is there.
  if (war.returning) showWar(war, war.s!);
}

/** Those of our commands that have had their turn meanwhile are done, and the others follow them. None are left if the computer plays for us. */
function renumberQueue(war: OnlineWar): void {
  const ownDone = war.done[war.seat];
  const waiting = war.gone.has(war.seat) ? [] : war.q.filter(([number]) => number > ownDone);
  war.q = waiting.map(([, command], index) => [ownDone + 1 + index, command]);
  war.lastNumber = ownDone + war.q.length;
}

/** Sends our commands that have no turn yet. The relay takes each once, however often it comes. */
export function sendQueue(war: OnlineWar, room: Room): void {
  war.queueSentAt = seconds();
  if (!war.live) return;
  for (const queued of war.q.slice(0, RESEND_AT_ONCE)) room.order({ c: queued });
}

/**
 * A command of ours. Without a connection it waits in the queue for the next one. Returns false if it cannot be sent: the computer plays for us, our
 * copy of the war is being replaced, or it is too much.
 */
export function sendCommand(war: OnlineWar, room: Room, command: Command): boolean {
  if (war.back || war.gone.has(war.seat)) return false;
  const copy: Command = JSON.parse(JSON.stringify(command));
  if (lettersIn(copy) > LONGEST_COMMAND || war.q.length > LONGEST_QUEUE) return false;
  war.lastNumber++;
  war.q.push([war.lastNumber, copy]);
  if (war.live) {
    if (war.q.length === 1) war.queueSentAt = seconds();
    room.order({ c: [war.lastNumber, copy] });
  }
  return true;
}
