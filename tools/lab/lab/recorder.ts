// Writes down what happens in a war, as metrics/records.ts wants it.
import type { GameEvent, PlayerId, State } from '../../../src/sim/types.ts';
import { STEP, type Holdings, type WarRecord } from '../metrics.ts';

/** So many seconds without anything happening to someone are dead air. */
const DEAD_AIR = 15;
/** Where each kind of building is in `Holdings`. */
const HOLDING = { base: 1, barracks: 2, castle: 3 } as const;

const STEPS_PER_SECOND = 30;
/** Is it time for another sample? */
export const isSampleDue = (s: State) => s.n % (STEPS_PER_SECOND * STEP) === 0;

type Written = Pick<WarRecord, 'samples' | 'outAt' | 'quiet' | 'days' | 'crates'>;

/** Keeps the record of one war. Tell it of every event and every step. */
export class Recorder {
  readonly written: Written;
  readonly #s: State;
  /** When something last happened to each player. */
  readonly #lastMet: number[];
  /** Crates that were fought over. */
  readonly #contested = new Set<number>();

  constructor(s: State) {
    this.#s = s;
    this.#lastMet = s.players.map(() => 0);
    this.written = {
      samples: [],
      outAt: s.players.map(() => null),
      quiet: s.players.map(() => 0),
      days: [],
      crates: { dropped: 0, opened: 0, foughtOver: 0 },
    };
  }

  /** Ends the time in which nothing happened to a player. */
  #endQuiet(player: PlayerId) {
    const gap = this.#s.t - this.#lastMet[player];
    if (gap >= DEAD_AIR) this.written.quiet[player] += gap;
    this.#lastMet[player] = this.#s.t;
  }

  /** Something happened to a player, or to nobody. */
  #met(player: PlayerId) {
    if (player >= 0 && this.written.outAt[player] === null) this.#endQuiet(player);
  }

  /** Something has happened. To be called before the list of events is emptied. */
  event(event: GameEvent) {
    const { crates, outAt } = this.written;
    const today = this.#today();
    if (event.k === 'duel') {
      this.#met(event.a[0]);
      this.#met(event.b[0]);
    } else if (event.k === 'die') {
      this.#met(event.o);
      today[0]++;
    } else if (event.k === 'take') {
      this.#met(event.o);
      this.#met(event.was);
      if (event.was >= 0) today[1]++;
    } else if (event.k === 'open') {
      this.#met(event.o);
      this.#met(event.from);
      crates.opened++;
    } else if (event.k === 'drop') crates.dropped++;
    else if (event.k === 'out') {
      this.#endQuiet(event.who);
      outAt[event.who] = Math.round(this.#s.t * 10) / 10;
    }
  }

  #today() {
    return (this.written.days[this.#s.day] ||= [0, 0]);
  }

  /** A step has been taken. */
  step() {
    for (const drop of this.#s.drops) {
      if (!drop.mixed || this.#contested.has(drop.id)) continue;
      this.#contested.add(drop.id);
      this.written.crates.foughtOver++;
    }
  }

  /** Writes down what everyone has. */
  sample() {
    const holdings = this.#s.players.map((): Holdings => [0, 0, 0, 0]);
    for (const troop of this.#s.troops) holdings[troop.o][0]++;
    for (const struct of this.#s.structs) if (struct.o >= 0) holdings[struct.o][HOLDING[struct.k]]++;
    this.written.samples.push(holdings);
  }

  /** The war is over. */
  end() {
    for (const player of this.#s.players) if (player.alive) this.#endQuiet(player.id);
  }
}
