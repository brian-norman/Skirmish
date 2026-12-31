// The clock of one war. It gives every command a turn, ten turns a second, and waits for nobody: a phone that fell
// behind asks for what it missed (sync) and runs through it. It cannot play the game and does not know its rules.
// Kept in memory only. If the server forgets it, the players' own copies open it again (see Room in relay.ts).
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
  WarId,
} from '../src/protocol.ts';

/** How long a turn lasts, in ms. */
export const TURN = 100;
/** After this long without a word from somebody, in ms, the computer plays for them. */
export const AWAY = 10000;
/** How many letters of commands to keep. */
export const KEEP = 4e6;
/** From how many turns on a copy from another player is quicker than running through it all. */
export const FAR = 3000;
// `as number`: what isInteger has just looked at.
const int = (v: unknown, lo: number, hi: number): v is number =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

/** Who is out of step at a turn, and somebody who is not. */
export interface Drift {
  off: Seat[];
  good: Seat;
}

/** One war: which turn it is at, the commands so far, and who is there. All moments are in ms, by the clock of whoever calls. */
export class War {
  // `declare`: the constructor makes them all, in this order.
  declare w: WarId;
  /** What everyone needs to begin. Never looked at. */
  declare go: object;
  /** Who sits where. */
  declare seats: PersonId[];
  /** Who opened it. */
  declare by: PersonId;
  /** The last turn that was given out. */
  declare turn: Turn;
  /** For each seat, how many of its commands were taken. */
  declare done: number[];
  /** The seats that the computer plays. */
  declare gone: Set<Seat>;
  /** The seats whose copy of the war has come to its end. */
  declare over: Set<Seat>;
  /** The commands of all turns after `low`. */
  declare log: LoggedCommand[];
  declare low: Turn;
  /** How many letters `log` has. */
  declare size: number;
  declare eras: Era[];
  /** For each seat, when it last gave a sign. */
  declare heard: number[];
  /** When the next turn is due. */
  declare next: number;
  /** What the next turn will have in it. */
  declare fresh: [seat: Seat, command: HeardCommand][];
  /** The fingerprints of turns that not everyone has sent theirs of yet. */
  declare marks: Map<Turn, Map<Seat, number>>;

  /** o: the war as it is opened, and when it is opened again also where it stood. `good` must have looked at it. */
  constructor(o: OpenWar<object>, by: PersonId, now: number) {
    const n = o.seats.length;
    this.w = o.w;
    this.go = o.go;
    this.seats = o.seats;
    this.by = by;
    this.turn = o.turn || 0;
    this.done = o.done || Array(n).fill(0);
    this.gone = new Set(o.gone || []);
    this.over = new Set();
    this.log = o.log || [];
    this.low = o.low || 0;
    this.size = 0;
    // Whoever opens a war again may have missed its last moments, so from there on it is another war for those who had not.
    this.eras = [...(o.eras || []), [Math.random().toString(36).slice(2, 10), this.turn] satisfies Era].slice(
      -50,
    );
    this.heard = Array(n).fill(now);
    this.next = now + TURN;
    this.fresh = [];
    this.marks = new Map();
    for (const h of this.log) this.size += JSON.stringify(h).length;
  }
  /** Is this a war that `me` may open? It comes from the network and can be anything, so inside, its type is only what it claims to be. */
  static good(o: unknown, me: PersonId): o is OpenWar<object>;
  static good(o: OpenWar<object> | null | undefined, me: PersonId): boolean {
    const n = o?.seats?.length;
    const list = <Item>(l: Item[] | undefined, f: (item: Item, i: number) => boolean) =>
      l === undefined || (Array.isArray(l) && l.every(f));
    return (
      !!o &&
      typeof o.w === 'string' &&
      o.w.length <= 40 &&
      !!o.go &&
      typeof o.go === 'object' &&
      int(n, 1, 8) &&
      o.seats.every((x) => typeof x === 'string' && x.length <= 40) &&
      o.seats.includes(me) &&
      [o.turn, o.low].every((v) => v === undefined || int(v, 0, 1e8)) &&
      (o.low || 0) <= (o.turn || 0) &&
      list(o.done, (v) => int(v, 0, 1e8)) &&
      (!o.done || o.done.length === n) &&
      list(o.gone, (i) => int(i, 0, n - 1)) &&
      list(
        o.eras,
        (e) => Array.isArray(e) && typeof e[0] === 'string' && e[0].length <= 20 && int(e[1], 0, o.turn || 0),
      ) &&
      list(
        o.log,
        (h, i) =>
          Array.isArray(h) &&
          int(h[0], (o.low || 0) + 1, o.turn || 0) &&
          (!i || h[0] >= o.log![i - 1][0]) &&
          int(h[1], 0, n - 1) &&
          Array.isArray(h[2]),
      )
    );
  }
  /** Puts something into the next turn. */
  add(i: Seat, cmd: HeardCommand): void {
    this.fresh.push([i, cmd]);
  }
  /** A command of somebody, their `seq`th. Neither has been looked at. */
  command(i: Seat, seq: unknown, cmd: unknown): void {
    // each exactly once and in order, however often it is sent
    if (
      this.gone.has(i) ||
      seq !== this.done[i] + 1 ||
      !Array.isArray(cmd) ||
      cmd[0] === 'ai' ||
      cmd[0] === 'me'
    ) {
      return;
    }
    this.done[i]++;
    this.add(i, cmd);
  }
  /** The computer plays for them from now on. */
  leave(i: Seat): void {
    if (!this.gone.has(i)) {
      this.gone.add(i);
      this.add(i, ['ai']);
    }
  }
  /** They play for themselves again. */
  back(i: Seat): void {
    if (this.gone.delete(i)) this.add(i, ['me']);
  }
  /** The turns that are due. null: nobody is there, so the war had better wait. */
  due(now: number): TurnNews[] | null {
    const here = this.heard.map((t) => now - t <= AWAY);
    if (!here.includes(true)) return null;
    here.forEach((h, i) => h || this.leave(i));
    if (now - this.next > 1000) this.next = now;
    const out: TurnNews[] = []; // the server itself was held up: go on from here, do not rush
    while (now >= this.next) {
      this.next += TURN;
      this.turn++;
      const l = this.fresh;
      this.fresh = [];
      out.push(l.length ? { t: this.turn, l } : { t: this.turn });
      for (const [i, c] of l) {
        const h: LoggedCommand = [this.turn, i, c];
        this.log.push(h);
        this.size += JSON.stringify(h).length;
      }
    }
    if (this.size > KEEP) {
      let k = 0;
      while (this.size > KEEP * 0.8) this.size -= JSON.stringify(this.log[k++]).length;
      this.low = this.log[k - 1][0];
      while (this.log[k]?.[0] === this.low) this.size -= JSON.stringify(this.log[k++]).length;
      this.log.splice(0, k);
    }
    return out;
  }
  /** Goes on after a wait. That the others were quiet too says nothing about them. */
  wake(now: number): void {
    this.heard = this.heard.map((t, i) => (this.gone.has(i) ? t : now));
    this.next = now + TURN;
  }
  /** Can somebody who has everything up to a turn of an era go on from there? */
  fits(era: unknown, at: unknown): at is Turn {
    if (!int(at, this.low, this.turn)) return false;
    const i = this.eras.findIndex((e) => e[0] === era);
    const next = this.eras[i + 1];
    return at === 0 || (i >= 0 && (!next || at <= next[1]));
  }
  /** What somebody needs who has everything up to a turn. */
  since(at: Turn): CatchUp {
    return {
      w: this.w,
      by: this.by,
      from: at,
      turn: this.turn,
      log: this.log.filter((h) => h[0] > at),
      done: this.done,
      gone: [...this.gone],
      eras: this.eras,
    };
  }
  /**
   * Takes a fingerprint `m` of a turn, neither of them looked at yet. Those of the same turn must be the same. Returns who is out of step and
   * somebody who is not, or null. Most votes win, then the first seat. `voters`: how many are to send one.
   */
  mark(i: Seat, turn: unknown, m: unknown, voters: number): Drift | null {
    if (!int(turn, 1, this.turn) || !int(m, 0, 2 ** 32)) return null;
    if (!this.marks.has(turn)) this.marks.set(turn, new Map());
    this.marks.get(turn)!.set(i, m);
    for (const [t, got] of this.marks) {
      if (got.size < voters && this.turn - t < 100) continue;
      this.marks.delete(t);
      const votes = new Map<number, Seat[]>();
      for (const [k, v] of [...got].sort((a, b) => a[0] - b[0])) votes.set(v, [...(votes.get(v) || []), k]);
      if (votes.size < 2) continue;
      const [right, ...wrong] = [...votes.values()].sort((a, b) => b.length - a.length);
      return { off: wrong.flat(), good: right[0] };
    }
    return null;
  }
}
