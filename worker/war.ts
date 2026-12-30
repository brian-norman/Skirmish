// @ts-nocheck
// The clock of one war. It gives every command a turn, ten turns a second, and waits for nobody: a phone that fell
// behind asks for what it missed (sync) and runs through it. It cannot play the game and does not know its rules.
// Kept in memory only. If the server forgets it, the players' own copies open it again (see Room in relay.ts).
export const TURN = 100;
export const AWAY = 10000; // after this long without a word from somebody, the computer plays for them
export const KEEP = 4e6;
export const FAR = 3000; // letters of commands to keep, and from how many turns on a copy from another player is quicker than running through it all
const int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

export class War {
  // o: { w: its name, go: what everyone needs to begin (never looked at), seats: who sits where }, and when it is opened again also where it stood.
  // over: the seats whose copy of the war has come to its end.
  constructor(o, by, now) {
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
    this.size = 0; // log: [turn, seat, command], of all turns after low
    // Whoever opens a war again may have missed its last moments, so from there on it is another war for those who had not.
    this.eras = [...(o.eras || []), [Math.random().toString(36).slice(2, 10), this.turn]].slice(-50); // [name, the turn it began]
    this.heard = Array(n).fill(now);
    this.next = now + TURN;
    this.fresh = [];
    this.marks = new Map();
    for (const h of this.log) this.size += JSON.stringify(h).length;
  }
  static good(o, me) {
    const n = o?.seats?.length;
    const list = (l, f) => l === undefined || (Array.isArray(l) && l.every(f));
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
          (!i || h[0] >= o.log[i - 1][0]) &&
          int(h[1], 0, n - 1) &&
          Array.isArray(h[2]),
      )
    );
  }
  add(i, cmd) {
    this.fresh.push([i, cmd]);
  }
  command(i, seq, cmd) {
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
  leave(i) {
    if (!this.gone.has(i)) {
      this.gone.add(i);
      this.add(i, ['ai']);
    }
  }
  back(i) {
    if (this.gone.delete(i)) this.add(i, ['me']);
  }
  // The turns that are due. null: nobody is there, so the war had better wait.
  due(now) {
    const here = this.heard.map((t) => now - t <= AWAY);
    if (!here.includes(true)) return null;
    here.forEach((h, i) => h || this.leave(i));
    if (now - this.next > 1000) this.next = now;
    const out = []; // the server itself was held up: go on from here, do not rush
    while (now >= this.next) {
      this.next += TURN;
      this.turn++;
      const l = this.fresh;
      this.fresh = [];
      out.push(l.length ? { t: this.turn, l } : { t: this.turn });
      for (const [i, c] of l) {
        const h = [this.turn, i, c];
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
  wake(now) {
    this.heard = this.heard.map((t, i) => (this.gone.has(i) ? t : now));
    this.next = now + TURN;
  } // after a wait: that the others were quiet too says nothing about them
  // Can somebody who has everything up to a turn of an era go on from there?
  fits(era, at) {
    if (!int(at, this.low, this.turn)) return false;
    const i = this.eras.findIndex((e) => e[0] === era);
    const next = this.eras[i + 1];
    return at === 0 || (i >= 0 && (!next || at <= next[1]));
  }
  since(at) {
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
  // Fingerprints of the same turn must be the same. Returns who is out of step and somebody who is not, or null. Most votes win, then the first seat.
  mark(i, turn, m, voters) {
    if (!int(turn, 1, this.turn) || !int(m, 0, 2 ** 32)) return null;
    if (!this.marks.has(turn)) this.marks.set(turn, new Map());
    this.marks.get(turn).set(i, m);
    for (const [t, got] of this.marks) {
      if (got.size < voters && this.turn - t < 100) continue;
      this.marks.delete(t);
      const votes = new Map();
      for (const [k, v] of [...got].sort((a, b) => a[0] - b[0])) votes.set(v, [...(votes.get(v) || []), k]);
      if (votes.size < 2) continue;
      const [right, ...wrong] = [...votes.values()].sort((a, b) => b.length - a.length);
      return { off: wrong.flat(), good: right[0] };
    }
    return null;
  }
}
