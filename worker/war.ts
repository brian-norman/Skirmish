// The clock of one war. It gives every command a turn, ten turns a second, and waits for nobody: a phone that fell
// behind asks for what it missed (sync) and runs through it. It cannot play the game and does not know its rules.
// Kept in memory only. If the server forgets it, the players' own copies open it again (see Room in room.ts).
import type {
  CatchUp,
  Era,
  HeardCommand,
  LoggedCommand,
  OpenWar,
  PersonId,
  Seat,
  Turn,
  TurnNews,
  Unchecked,
  WarId,
} from '../src/protocol.ts';
import { isTextUpTo, isWholeNumber } from './checks.ts';

/** How long a turn lasts, in ms. */
export const TURN = 100;
/** After this long without a word from somebody, in ms, the computer plays for them. */
export const AWAY = 10000;
/** How many letters of commands to keep. */
export const KEEP = 4e6;
/** From how many turns on a copy from another player is quicker than running through it all. */
export const FAR = 3000;

/** How many letters of commands are left when the oldest have been dropped. Fewer than `KEEP`, so that it happens only now and then. */
const KEEP_WHEN_DROPPING = KEEP * 0.8;
/** When the next turn is so late, in ms, the server itself was held up. */
const HELD_UP = 1000;
/** After so many turns the fingerprints of a turn are compared, even if some are missing. */
const WAIT_FOR_MARKS = 100;
/** How many eras of a war to remember. */
const MOST_ERAS = 50;

// What a war that somebody opens may have in it.
const MOST_SEATS = 8;
const LONGEST_ID = 40;
const LONGEST_ERA_NAME = 20;
const HIGHEST_COUNT = 1e8;
const HIGHEST_MARK = 2 ** 32;

/** Who is out of step at a turn, and somebody who is not. */
export interface Drift {
  off: Seat[];
  good: Seat;
}

/** How much a command adds to the length of the log. */
const lettersOf = (logged: LoggedCommand): number => JSON.stringify(logged).length;

/** A number that is counted up during a war. */
const isCount = (value: unknown): value is number => isWholeNumber(value, 0, HIGHEST_COUNT);

/** A list in which everything passes. Missing is fine. */
const isMissingOrListOf = (value: unknown, passes: (item: unknown) => boolean): boolean =>
  value === undefined || (Array.isArray(value) && value.every(passes));

/** An `Era` that began no later than `lastTurn`. */
const isEra = (value: unknown, lastTurn: Turn): boolean =>
  Array.isArray(value) && isTextUpTo(value[0], LONGEST_ERA_NAME) && isWholeNumber(value[1], 0, lastTurn);

/** Commands in the order of their turns, all of them after `low` and up to `lastTurn`. What the commands say is for the pages to check. */
function isLog(value: unknown, low: Turn, lastTurn: Turn, seatCount: number): boolean {
  let earliest = low + 1;
  return isMissingOrListOf(value, (logged) => {
    if (!Array.isArray(logged)) return false;
    const [turn, seat, command] = logged as unknown[];
    if (!isWholeNumber(turn, earliest, lastTurn)) return false;
    earliest = turn;
    return isWholeNumber(seat, 0, seatCount - 1) && Array.isArray(command);
  });
}

/** One war: which turn it is at, the commands so far, and who is there. All moments are in ms, by the clock of whoever calls. */
export class War {
  readonly id: WarId;
  /** What everyone needs to begin. Never looked at. */
  readonly settings: object;
  /** Who sits where. */
  readonly seats: PersonId[];
  readonly openedBy: PersonId;
  /** The last turn that was given out. */
  turn: Turn;
  /** For each seat, how many of its commands were taken. */
  readonly done: number[];
  /** The seats that the computer plays. */
  readonly gone: Set<Seat>;
  /** The seats whose copy of the war has come to its end. */
  readonly over = new Set<Seat>();
  /** The commands of all turns after `low`. */
  readonly log: LoggedCommand[];
  low: Turn;
  /** How many letters `log` has. */
  logLength = 0;
  /** The name of the era that began when the war was opened here. */
  readonly era: string;
  /** That one, and those before it. */
  readonly eras: Era[];
  /** For each seat, when it last gave a sign. */
  heard: number[];
  /** When the next turn is due. */
  nextTurnAt: number;
  /** What the next turn will have in it. */
  private nextCommands: [seat: Seat, command: HeardCommand][] = [];
  /** The fingerprints of turns that not everyone has sent theirs of yet. */
  readonly marks = new Map<Turn, Map<Seat, number>>();

  /** `open`: the war as it is opened, and when it is opened again also where it stood. `good` must have looked at it. */
  constructor(open: OpenWar<object>, openedBy: PersonId, now: number) {
    const seatCount = open.seats.length;
    this.id = open.w;
    this.settings = open.go;
    this.seats = open.seats;
    this.openedBy = openedBy;
    this.turn = open.turn || 0;
    this.done = open.done || Array(seatCount).fill(0);
    this.gone = new Set(open.gone);
    this.log = open.log || [];
    this.low = open.low || 0;
    // Whoever opens a war again may have missed its last moments, so from there on it is another war for those who had not.
    this.era = Math.random().toString(36).slice(2, 10);
    const eras: Era[] = [...(open.eras || []), [this.era, this.turn]];
    this.eras = eras.slice(-MOST_ERAS);
    this.heard = Array(seatCount).fill(now);
    this.nextTurnAt = now + TURN;
    for (const logged of this.log) this.logLength += lettersOf(logged);
  }

  /** Is this a war that `sender` may open? It comes from the network and can be anything. */
  static good(value: unknown, sender: PersonId): value is OpenWar<object> {
    if (!value) return false;
    const open: Unchecked<OpenWar> = value;
    if (!isTextUpTo(open.w, LONGEST_ID)) return false;
    if (!open.go || typeof open.go !== 'object') return false;

    // `as`: only what it claims to be. If it is something else with a length, the next lines throw.
    const seats = open.seats as PersonId[] | null | undefined;
    const seatCount = seats?.length;
    if (!seats || !isWholeNumber(seatCount, 1, MOST_SEATS)) return false;
    if (!seats.every((person) => isTextUpTo(person, LONGEST_ID))) return false;
    if (!seats.includes(sender)) return false;

    if (!(open.turn === undefined || isCount(open.turn))) return false;
    if (!(open.low === undefined || isCount(open.low))) return false;
    const lastTurn = open.turn ?? 0;
    const low = open.low ?? 0;
    if (low > lastTurn) return false;

    if (!isMissingOrListOf(open.done, isCount)) return false;
    if (Array.isArray(open.done) && open.done.length !== seatCount) return false;
    return (
      isMissingOrListOf(open.gone, (seat) => isWholeNumber(seat, 0, seatCount - 1)) &&
      isMissingOrListOf(open.eras, (era) => isEra(era, lastTurn)) &&
      isLog(open.log, low, lastTurn, seatCount)
    );
  }

  /** A command of somebody, their `number`th. Neither has been looked at. Each is taken exactly once and in order, however often it is sent. */
  command(seat: Seat, number: unknown, command: unknown): void {
    if (this.gone.has(seat) || number !== this.done[seat] + 1) return;
    if (!Array.isArray(command)) return;
    // These two are for the relay itself to say.
    if (command[0] === 'ai' || command[0] === 'me') return;
    this.done[seat]++;
    this.nextCommands.push([seat, command]);
  }

  /** The computer plays for them from now on. */
  leave(seat: Seat): void {
    if (this.gone.has(seat)) return;
    this.gone.add(seat);
    this.nextCommands.push([seat, ['ai']]);
  }

  /** They play for themselves again. */
  back(seat: Seat): void {
    const wasGone = this.gone.delete(seat);
    if (wasGone) this.nextCommands.push([seat, ['me']]);
  }

  /** The turns that are due. null: nobody is there, so the war had better wait. */
  due(now: number): TurnNews[] | null {
    const isHere = this.heard.map((heardAt) => now - heardAt <= AWAY);
    if (!isHere.includes(true)) return null;
    for (const [seat, here] of isHere.entries()) {
      if (!here) this.leave(seat);
    }
    // The server itself was held up: go on from here, do not rush.
    if (now - this.nextTurnAt > HELD_UP) this.nextTurnAt = now;
    const turns: TurnNews[] = [];
    while (now >= this.nextTurnAt) {
      this.nextTurnAt += TURN;
      turns.push(this.takeTurn());
    }
    if (this.logLength > KEEP) this.dropOldest();
    return turns;
  }

  /** Gives out one turn, with every command that came since the last. */
  private takeTurn(): TurnNews {
    this.turn++;
    const commands = this.nextCommands;
    this.nextCommands = [];
    for (const [seat, command] of commands) {
      const logged: LoggedCommand = [this.turn, seat, command];
      this.log.push(logged);
      this.logLength += lettersOf(logged);
    }
    return commands.length > 0 ? { t: this.turn, l: commands } : { t: this.turn };
  }

  /** Drops the oldest commands of a log that got too long, always all those of a turn. */
  private dropOldest(): void {
    let dropped = 0;
    while (this.logLength > KEEP_WHEN_DROPPING || this.log[dropped]?.[0] === this.low) {
      const oldest = this.log[dropped];
      this.logLength -= lettersOf(oldest);
      this.low = oldest[0];
      dropped++;
    }
    this.log.splice(0, dropped);
  }

  /** Goes on after a wait. That the others were quiet too says nothing about them. */
  wake(now: number): void {
    this.heard = this.heard.map((heardAt, seat) => (this.gone.has(seat) ? heardAt : now));
    this.nextTurnAt = now + TURN;
  }

  /** Can somebody who has everything up to the turn `at` of an era go on from there? */
  fits(era: unknown, at: unknown): at is Turn {
    if (!isWholeNumber(at, this.low, this.turn)) return false;
    if (at === 0) return true;
    const index = this.eras.findIndex(([name]) => name === era);
    if (index < 0) return false;
    if (index === this.eras.length - 1) return true;
    const [, nextBegan] = this.eras[index + 1];
    return at <= nextBegan;
  }

  /** Is somebody who has everything up to a turn better off with a copy from another player? */
  isFarBehind(at: Turn): boolean {
    return this.turn - at > FAR;
  }

  /** What somebody needs who has everything up to a turn. */
  since(at: Turn): CatchUp {
    return {
      w: this.id,
      by: this.openedBy,
      from: at,
      turn: this.turn,
      log: this.log.filter(([turn]) => turn > at),
      done: this.done,
      gone: [...this.gone],
      eras: this.eras,
    };
  }

  /**
   * Takes a fingerprint of a turn, neither of them looked at yet. Those of the same turn must be the same. Returns who is out of step and
   * somebody who is not, or null. `voters`: how many are to send one.
   */
  mark(seat: Seat, turn: unknown, mark: unknown, voters: number): Drift | null {
    if (!isWholeNumber(turn, 1, this.turn) || !isWholeNumber(mark, 0, HIGHEST_MARK)) return null;
    const marksOfTurn = this.marks.get(turn) ?? new Map<Seat, number>();
    marksOfTurn.set(seat, mark);
    this.marks.set(turn, marksOfTurn);

    for (const [markedTurn, marks] of this.marks) {
      const isWaiting = marks.size < voters && this.turn - markedTurn < WAIT_FOR_MARKS;
      if (isWaiting) continue;
      this.marks.delete(markedTurn);
      const drift = findDrift(marks);
      if (drift) return drift;
    }
    return null;
  }
}

/** Compares the fingerprints of one turn. Most votes win, then the first seat. Null if all are the same. */
function findDrift(marks: Map<Seat, number>): Drift | null {
  const seatsByMark = new Map<number, Seat[]>();
  for (const [seat, mark] of [...marks].sort(([a], [b]) => a - b)) {
    seatsByMark.set(mark, [...(seatsByMark.get(mark) ?? []), seat]);
  }
  if (seatsByMark.size < 2) return null;
  const [right, ...wrong] = [...seatsByMark.values()].sort((a, b) => b.length - a.length);
  return { off: wrong.flat(), good: right[0] };
}
