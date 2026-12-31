// Tells the server (worker/stats.ts) when a war starts and how it ends. Anonymous: a random number
// stands for this browser, and nothing about the person is sent. A report that fails is forgotten.
import type { Piece, PlayerId, Player, State } from './sim/types.ts';

/** The kind of war. */
type Mode = 'first' | 'solo' | 'campaign' | 'online' | 'teams';
/** What is known of a war when it starts. */
export interface WarFacts {
  /** A random number for the war. Online everyone in it shares one, and otherwise it is made here. */
  war?: string;
  mode: Mode;
  /** How many people play. */
  people: number;
  /** How many rivals there are, computers and people. */
  rivals: number;
  /** The difficulty, or null where nobody chose one. */
  level: string | null;
  /** The mission of the campaign, or null in any other war. */
  mission: string | null;
}
/** What is counted while a war goes on. Saved with it. */
interface Tally {
  /** Real seconds spent on it. */
  played: number;
  /** Seconds of the war that were dead air for this person, up to `last`. */
  quiet: number;
  /** When something last happened to them, on the clock of the war. */
  last: number;
  /** Everyone's troops and buildings at each dawn, as `story` in worker/stats.ts describes them. A dawn missed is ''. */
  story: string[];
  /** The morning cards, two letters for each morning: the one taken and the one left. */
  picks: string;
  // The rest is missing until the first frame has been counted.
  /** How long the war has run. */
  seconds?: number;
  /** Rival sides still standing. */
  foes?: number;
  /** Who the rivals are (`kind`), separated by commas. */
  tempers?: string;
  /** Which kind of rival took this person's last base. Missing while they have one. */
  beat?: string;
  /** The moment it came down to this person and one rival, and how many troops each had then: "seconds.own.theirs". Missing before. */
  two?: string;
  /** The last day of the war on which `away` reported. */
  told?: number;
}
/** What this page knows about a war for the statistics. Plain data, saved with the war so that it is not counted twice. */
export interface War extends WarFacts {
  war: string;
  /** Missing before the first frame. */
  seen?: Tally;
  /** The end has been reported. */
  done?: boolean;
}
/** How a war ended for this person. */
export interface Ending {
  won: boolean;
  days: number;
  /** Duels won. */
  kills: number;
  /** Buildings taken. */
  taken: number;
  /** They conceded. */
  gave: boolean;
}
/** How a war has gone so far, as it is sent. `Tally` says what each is. */
interface Progress extends Pick<Tally, 'seconds' | 'played' | 'quiet' | 'foes' | 'picks' | 'tempers'> {
  /** The kind of map, "shape,climate", or null on one made by hand. */
  map: string | null;
  beat: string | null;
  two: string | null;
  /** The dawns, separated by semicolons. */
  story: string;
}
/**
 * Everything that is ever sent about a war, but for two things that `send` adds: the random number of this browser and the kind of device.
 * Players are promised that there is nothing else ("What is kept" in .claude/rules/stats.md): never a name or the code of a room.
 */
interface Report extends WarFacts {
  war: string;
  so?: Progress;
  /** Missing until the war is over. */
  end?: Ending;
}
/** Whom an event is about, in those that say so: whose it is now, whose it was, and from whom somebody came. */
interface Concerned {
  o: PlayerId;
  was?: PlayerId;
  from?: PlayerId;
}

const KEY = 'skirmish.player';
const make = () =>
  Array.from(crypto.getRandomValues(new Uint8Array(16)), (b) => b.toString(16).padStart(2, '0')).join('');
let me: string | null = null;
function player(): string {
  if (me) return me;
  try {
    me = localStorage.getItem(KEY);
  } catch {}
  if (!/^[a-z0-9]{8,32}$/.test(me || '')) {
    me = make();
    try {
      localStorage.setItem(KEY, me);
    } catch {}
  }
  return me!; // the lines above have made one if there was none
}
// Told by the main way of pointing, so a laptop with a touch screen is a desktop. The short side of the screen tells a phone from a tablet, whichever way it is held.
const device = () =>
  !matchMedia('(pointer: coarse)').matches
    ? 'desktop'
    : Math.min(screen.width, screen.height) < 600
      ? 'phone'
      : 'tablet';
function send(o: Report) {
  // not from a file on disk, nor from a browser driven by a script, such as the tests
  if (!/^https?:$/.test(location.protocol) || navigator.webdriver) return;
  try {
    fetch('/stat', {
      method: 'POST',
      body: JSON.stringify({ ...o, player: player(), device: device() }),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
const LULL = 15; // seconds without anything happening to someone before it counts as dead air, as in test/lab.js
const foes = (s: State, me: PlayerId) =>
  new Set(s.players.filter((p) => p.alive && p.team !== s.players[me].team).map((p) => p.team)).size; // rival sides still standing
const others = (s: State, me: PlayerId) => s.players.map((p) => p.id).filter((i) => i !== me); // in the order of the story
const kind = (p: Player) => p.temper || p.mind || 'person'; // who a rival is: a temper, a campaign character, or somebody at another screen
function sofar(war: War, s: State): Progress | undefined {
  const m = war.seen;
  if (!m) return;
  const lull = s.t - m.last;
  return {
    seconds: m.seconds,
    played: Math.round(m.played),
    quiet: Math.round(m.quiet + (lull >= LULL ? lull : 0)),
    foes: m.foes,
    map: s.place ? s.place.join() : null,
    picks: m.picks,
    tempers: m.tempers,
    beat: m.beat ?? null,
    two: m.two ?? null,
    story: m.story.join(';').slice(0, 3000),
  };
}
export const Stats = {
  // Called every frame of a war. Keeps count, in the war itself, of what test/metrics.js needs to judge real wars as it does simulated ones.
  // played: real seconds spent on it, dt being 0 while it is paused.
  watch(war: War | null, s: State, me: PlayerId, dt: number): void {
    if (!war || war.done) return;
    const m = (war.seen ||= { played: 0, quiet: 0, last: s.t, story: [], picks: '' });
    m.played += dt;
    m.seconds = Math.floor(s.t);
    m.foes = foes(s, me);
    m.tempers = others(s, me)
      .map((i) => kind(s.players[i]))
      .join();
    for (const e of s.ev) {
      if (e.k === 'out' && e.who === me && !e.gave && e.by >= 0) m.beat = kind(s.players[e.by]);
    }
    const left = s.players.filter((p) => p.alive && p.id !== me);
    if (!m.two && s.players.length > 2 && s.players[me].alive && left.length === 1 && m.foes === 1) {
      const last = left[0].id;
      const n = [0, 0];
      for (const t of s.troops) {
        if (t.o === me) n[0]++;
        else if (t.o === last) n[1]++;
      }
      m.two = [m.seconds, ...n].join('.');
    } // the war comes down to two
    let met = false;
    let dawn = false;
    for (const e of s.ev) {
      if (e.k === 'day') dawn = true;
      if (
        e.k === 'duel'
          ? e.a[0] === me || e.b[0] === me
          : e.k === 'die' || e.k === 'take' || e.k === 'open'
            ? e.o === me || (e as Concerned).was === me || (e as Concerned).from === me
            : false
      ) {
        met = true;
      }
    }
    if (met) {
      if (s.t - m.last >= LULL) m.quiet += s.t - m.last;
      m.last = s.t;
    }
    if (dawn && !s.teams && s.day <= 40) {
      // everyone's troops, bases, barracks and castles, this person's first
      const line = [me, ...others(s, me)]
        .map((o) => {
          const n = [0, 0, 0, 0];
          for (const t of s.troops) n[0] += +(t.o === o);
          for (const b of s.structs) if (b.o === o) n[b.k === 'base' ? 1 : b.k === 'barracks' ? 2 : 3]++;
          return n.map((v) => v.toString(36)).join('.');
        })
        .join(',');
      while (m.story.length < s.day - 1) m.story.push('');
      m.story[s.day - 1] = line;
    } // a dawn missed while away is left empty
  },
  // The morning card somebody took, and the one they left.
  pick(war: War | null, took: Piece, left: Piece): void {
    const m = war?.seen;
    if (m && m.picks.length < 80) m.picks += took[0] + left[0];
  },
  // Somebody looks away and may not come back: say how far they got, at most once a day of the war.
  away(war: War | null, s: State): void {
    const m = war?.seen;
    if (!m || war.done || s.day <= (m.told || 0)) return;
    m.told = s.day;
    const { seen, ...what } = war;
    send({ ...what, so: sofar(war, s) });
  },
  // what: { mode, people, rivals, level, mission }, and in an online war an id everyone in it shares. Returns the war, plain data to save with it.
  start(what: WarFacts): War {
    const war = { war: make(), ...what };
    send(war);
    return war;
  },
  // Once a war is over for this person.
  end(war: War | null, end: Ending, s?: State): void {
    if (!war || war.done) return;
    war.done = true;
    const { done, seen, ...what } = war;
    send({ ...what, end, so: s && sofar(war, s) });
  },
};
