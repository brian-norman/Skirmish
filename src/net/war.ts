// The war we are in: how it begins, who sits where, and showing it to the page.
import type { PersonId, Seat, WarSettings } from '../protocol.ts';
import type { State } from '../sim/types.ts';
import { isWholeNumber } from './checks.ts';
import { seconds } from './clock.ts';
import { NEVER } from './limits.ts';
import { callbacks } from './session.ts';
import { peopleIn, warIdOf } from './settings.ts';
import type { OnlineWar } from './types.ts';

/** How many turns to stay behind the clock at first. */
const FIRST_MARGIN = 2;
/** For how many seconds there must be a turn to spare before we stay less far behind, at least. */
export const SOONEST_EASE = 15;
/** More turns than are ever in hand while nothing is wrong, for a count that looks for the fewest. */
export const PLENTY_IN_HAND = 9;
/** After how many silent seconds the line counts as dead, while turns come as they should. */
export const PATIENCE = 2.5;

/** A war of which no turn has come yet. */
export function newWar(settings: WarSettings, seat: Seat): OnlineWar {
  const now = seconds();
  return {
    id: warIdOf(settings),
    settings,
    seat,
    s: null,
    live: false,
    askedAt: NEVER,
    signedAt: NEVER,
    lastTurnAt: now,
    patience: PATIENCE,
    outOfTouchSince: 0,
    endedAt: 0,
    back: null,
    returning: null,
    uselessAt: [],
    copySentAt: {},
    recv: 0,
    at: 0,
    stepsDone: 0,
    floor: 0,
    log: [],
    eras: [],
    done: Array(settings.seats.length).fill(0),
    gone: new Set(),
    mark: null,
    q: [],
    queueSentAt: 0,
    lastNumber: 0,
    running: false,
    unplayed: 0,
    margin: FIRST_MARGIN,
    marginCheckedAt: now,
    fewestInHand: PLENTY_IN_HAND,
    secondsToEase: SOONEST_EASE,
  };
}

/** Somebody's seat in the war, or -1. */
export const seatOf = (war: OnlineWar, id: PersonId): Seat =>
  war.settings.seats.findIndex(([person]) => person === id);

/** Those of a list of seats that there are in this war. */
export const seatsIn = (war: OnlineWar, seats: Seat[]): Set<Seat> =>
  new Set(seats.filter((seat) => isWholeNumber(seat, 0, war.settings.seats.length - 1)));

/** We do not follow the war just now, and ask for what we missed at the next opportunity. */
export function loseTouch(war: OnlineWar): void {
  war.live = false;
  war.askedAt = NEVER;
}

/** Hands the page the war as it stands now, after our copy was replaced. Whoever was coming back to it has arrived. */
export function showWar(war: OnlineWar, state: State): void {
  const { returning, seat, settings } = war;
  war.returning = null;
  callbacks.back({ state, seat, level: settings.level, seats: peopleIn(settings), cold: Boolean(returning) });
  returning?.arrived();
}
