// When our copy of the war is no use any more, because it is too old or out of step: asking the others for theirs, and giving them ours.
// `war.back` is set while we need one.
import type { PersonId, Shot } from '../protocol.ts';
import type { Room } from '../relay-client.ts';
import { dateInMs, seconds } from './clock.ts';
import { isCopyOf, loadCopy, openingOf, shotOf } from './copy.ts';
import { CAN_ZIP, pack, partLetters, readPart, readWant, unpack, wantLetter } from './letters.ts';
import { NEVER } from './limits.ts';
import { replaceLetters } from './outbox.ts';
import { peers, quit, self, session, warInPlay } from './session.ts';
import type { OnlineWar, Rescue } from './types.ts';
import { seatOf, showWar } from './war.ts';

/** When a copy was no use more often than this within `USELESS_WITHIN` seconds, we give up. */
const MOST_USELESS = 8;
const USELESS_WITHIN = 60;
/** After so many seconds without a new part we ask the next person. */
const ASK_AGAIN = 4;
/** After so many seconds without a copy we go on with our own, if we have one: with others around who may have a better one, and alone. */
const REOPEN_WITH_OTHERS = 12;
const REOPEN_ALONE = 3;
/** After so many seconds without a copy we give up, if we have none of our own. */
const GIVE_UP = 15;
/** How many seconds must be between two copies for the same person. */
const COPY_EVERY = 1.5;
/** The most letters that a copy may come in. */
const MOST_PARTS = 300;
/** Requests are numbered by the clock, so that those of a page and of the same page opened again differ. This keeps the numbers short. */
const REQUEST_NUMBERS = 1e9;

/** The number of our last request. */
let lastRequest = 0;

/** What we have is no use any more. `tryFirst`: somebody whose copy is good. */
export function discardCopy(war: OnlineWar, tryFirst?: PersonId): void {
  const now = seconds();
  war.uselessAt = [...war.uselessAt.filter((moment) => now - moment < USELESS_WITHIN), now];
  if (war.uselessAt.length > MOST_USELESS) return quit('drift');
  war.back = { since: now, askedAt: NEVER, request: 0, giver: '', tryFirst, parts: [] };
  war.live = false;
  war.q = [];
  war.mark = null;
}

/** Asks for a copy, one person after the other. If nobody has the war any more, goes on from what we last saw. */
export function seekCopy(war: OnlineWar, room: Room, rescue: Rescue, now: number): void {
  if (now - rescue.askedAt < ASK_AGAIN) return;
  rescue.askedAt = now;
  rescue.parts = [];
  const others = peers()
    .filter((peer) => !peer.sameTab && !peer.presence.bye && seatOf(war, peer.peer) >= 0)
    .map((peer) => peer.peer);
  const waited = now - rescue.since;
  if (war.s && waited > (others.length > 0 ? REOPEN_WITH_OTHERS : REOPEN_ALONE)) {
    // The relay refuses if somebody does have it.
    rescue.isReopening = true;
    room.order({ open: openingOf(war, war.recv) });
  } else if (!war.s && waited > GIVE_UP) {
    return quit('nobody');
  }
  if (others.length > 0) askForCopy(room, rescue, others);
}

/** Asks whoever is said to have a good copy, or else the next of the others after the one we asked last. */
function askForCopy(room: Room, rescue: Rescue, others: PersonId[]): void {
  const { tryFirst } = rescue;
  const next = others[(others.indexOf(rescue.giver) + 1) % others.length];
  rescue.giver = tryFirst && others.includes(tryFirst) ? tryFirst : next;
  rescue.tryFirst = null;
  lastRequest = Math.max(lastRequest + 1, dateInMs() % REQUEST_NUMBERS);
  rescue.request = lastRequest;
  room.post(rescue.giver, wantLetter(rescue.request));
}

/** A letter has come. It can be any text, and only counts if it is from somebody else in the war. */
export async function readLetter(room: Room, from: PersonId, text: string): Promise<void> {
  const war = warInPlay();
  if (!war || typeof text !== 'string' || from === self() || seatOf(war, from) < 0) return;
  const want = readWant(text);
  if (want) return handOver(war, room, from, want.request, want.canUnzip);
  if (war.back && from === war.back.giver) return takePart(war, war.back, text);
}

/** Hands our copy to somebody who asked for it, unless it is no use either. */
async function handOver(
  war: OnlineWar,
  room: Room,
  to: PersonId,
  request: number,
  canUnzip: boolean,
): Promise<void> {
  const now = seconds();
  if (!war.s || !war.live || war.back || now - war.copySentAt[to] < COPY_EVERY) return;
  war.copySentAt[to] = now;
  const isZipped = canUnzip && CAN_ZIP;
  const packed = await pack(shotOf(war, war.s), isZipped);
  // Zipping takes a moment. We may be elsewhere by now, or they have asked again.
  if (session.war !== war || session.room !== room || war.copySentAt[to] !== now) return;
  // An older copy may be half sent.
  replaceLetters(to, partLetters(request, isZipped, packed));
}

/** A part of the copy we asked for. With the last one, we go on from there. */
async function takePart(war: OnlineWar, rescue: Rescue, text: string): Promise<void> {
  const part = readPart(text);
  if (!part || part.request !== rescue.request) return;
  if (part.count > MOST_PARTS || part.index >= part.count) return;
  rescue.askedAt = seconds();
  rescue.parts[part.index] = part.data;
  // Not its length: there may be holes.
  if (Object.keys(rescue.parts).length < part.count) return;
  const packed = rescue.parts.join('');
  rescue.parts = [];
  try {
    // `as`: only what it claims to be. `isCopyOf` looks at it.
    const copy = (await unpack(packed, part.isZipped)) as Shot;
    // Unzipping takes a moment. We may be elsewhere by now, or have asked somebody else.
    if (session.war !== war || war.back !== rescue || rescue.request !== part.request) return;
    if (!isCopyOf(war, copy)) return;
    const state = loadCopy(war, copy);
    // Whoever is on the way back to the page is shown the war once it is up to date.
    if (!war.returning) showWar(war, state);
  } catch (error) {
    console.warn('Skirmish: could not read the war', error);
  }
}
