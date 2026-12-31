// What is counted while a war goes on, for the statistics: what tools/lab/metrics.ts needs to judge real wars as it does simulated ones.
import type { StatProgress } from '../protocol.ts';
import type { GameEvent, Piece, PlayerId, Player, SavedState, State, StructKind } from '../sim/types.ts';

/** What is counted while a war goes on. Saved with it. */
export interface Tally {
  /** Real seconds spent on it. */
  played: number;
  /** Seconds of the war that were dead air for this person, up to `last`. */
  quiet: number;
  /** When something last happened to them, on the clock of the war. */
  last: number;
  /** Everyone's troops and buildings at each dawn, as `story` in worker/stat-table.ts describes them. A dawn missed is ''. */
  story: string[];
  /** The morning cards, two letters for each morning: the one taken and the one left. */
  picks: string;
  /** How long the war has run. */
  seconds: number;
  /** Rival sides still standing. */
  foes: number;
  /** Who the rivals are (`kind`), separated by commas. Missing from wars saved by older versions. */
  tempers?: string;
  /** Which kind of rival took this person's last base. Missing while they have one. */
  beat?: string;
  /** The moment it came down to this person and one rival, and how many troops each had then: "seconds.own.theirs". Missing before. */
  two?: string;
  /** Orders they gave that were carried out. Missing before the first. */
  acts?: number;
  /** The first day of the war on which looking away is reported again. Missing until it has been. */
  told?: number;
}

/** Seconds without anything happening to someone before it counts as dead air, as in tools/lab/metrics.ts. */
const LULL = 15;
/** The last day of a war whose dawn is told in the story. */
const STORY_DAYS = 40;
/** The longest story that is sent, in letters. */
const STORY_LENGTH = 3000;
/** The most letters that are kept about morning cards. */
const PICKS_LENGTH = 80;
/** Numbers in the story are written with digits and small letters. */
const STORY_BASE = 36;

/** A tally in which nothing has been counted, for a war that is first seen now. */
export const newTally = (s: State): Tally => ({
  played: 0,
  quiet: 0,
  last: s.t,
  story: [],
  picks: '',
  seconds: 0,
  foes: 0,
});

/** How many rival sides are still standing. */
function rivalSides(s: State, me: PlayerId): number {
  const mySide = s.players[me].team;
  const standing = s.players.filter((player) => player.alive && player.team !== mySide);
  return new Set(standing.map((player) => player.team)).size;
}
/** Everybody but this person, in the order of the story. */
const others = (s: State, me: PlayerId) => s.players.filter((player) => player.id !== me);
/** Who a rival is: a temper, a campaign character, or somebody at another screen. */
const kind = (player: Player) => player.temper || player.mind || 'person';
const troopsOf = (s: SavedState, owner: PlayerId) => s.troops.filter((troop) => troop.o === owner).length;

/** Which kind of rival has just taken this person's last base, if one has. */
function beatenBy(s: State, me: PlayerId): string | undefined {
  let beat: string | undefined;
  for (const event of s.ev) {
    if (event.k === 'out' && event.who === me && !event.gave && event.by >= 0) {
      beat = kind(s.players[event.by]);
    }
  }
  return beat;
}

/** The only player left besides this person, in a war of three or more that has come down to the two of them. */
function lastRival(s: State, me: PlayerId): Player | undefined {
  if (s.players.length <= 2 || !s.players[me].alive) return undefined;
  const left = others(s, me).filter((player) => player.alive);
  return left.length === 1 && left[0].team !== s.players[me].team ? left[0] : undefined;
}

/** Did this happen to this person? Only clashes, falls, captures and crates count as something happening. */
function happenedTo(me: PlayerId, event: GameEvent): boolean {
  switch (event.k) {
    case 'duel':
      return event.a[0] === me || event.b[0] === me;
    case 'die':
      return event.o === me;
    case 'take':
      return event.o === me || event.was === me;
    case 'open':
      return event.o === me || event.from === me;
    default:
      return false;
  }
}

/** What somebody has at a dawn: troops, bases, barracks and castles. */
function holdings(s: State, owner: PlayerId): string {
  const count = (built: StructKind) => s.structs.filter(({ o, k }) => o === owner && k === built).length;
  return [troopsOf(s, owner), count('base'), count('barracks'), count('castle')]
    .map((number) => number.toString(STORY_BASE))
    .join('.');
}

/** Writes this dawn into the story, this person first. A dawn missed while away is left empty. */
function tellDawn(tally: Tally, s: State, me: PlayerId): void {
  const line = [s.players[me], ...others(s, me)].map((player) => holdings(s, player.id)).join(',');
  while (tally.story.length < s.day - 1) tally.story.push('');
  tally.story[s.day - 1] = line;
}

/** Counts one frame. `dt`: the real seconds it took, 0 while the war is paused. */
export function countFrame(tally: Tally, s: State, me: PlayerId, dt: number): void {
  tally.played += dt;
  tally.seconds = Math.floor(s.t);
  tally.foes = rivalSides(s, me);
  tally.tempers = others(s, me).map(kind).join();

  const beat = beatenBy(s, me);
  if (beat) tally.beat = beat;

  const rival = tally.two ? undefined : lastRival(s, me);
  if (rival) tally.two = [tally.seconds, troopsOf(s, me), troopsOf(s, rival.id)].join('.');

  if (s.ev.some((event) => happenedTo(me, event))) {
    tally.quiet += deadAir(tally, s);
    tally.last = s.t;
  }
  const dawn = s.ev.some((event) => event.k === 'day');
  if (dawn && !s.teams && s.day <= STORY_DAYS) tellDawn(tally, s, me);
}

/** Seconds of dead air since something last happened to this person. */
function deadAir(tally: Tally, s: SavedState): number {
  const lull = s.t - tally.last;
  return lull >= LULL ? lull : 0;
}

/** Notes the first letters of the morning card somebody took and of the one they left. */
export function notePick(tally: Tally, took: Piece, left: Piece): void {
  if (tally.picks.length < PICKS_LENGTH) tally.picks += took[0] + left[0];
}

/** Counts an order that was carried out. Next to none means that somebody never found out how to play. */
export function noteOrder(tally: Tally): void {
  tally.acts = (tally.acts || 0) + 1;
}

/** This person's troops and those of the strongest rival: "own.theirs". */
function troopBalance(s: SavedState, me: PlayerId): string {
  const rivals = s.players.filter((player) => player.team !== s.players[me].team);
  const strongest = Math.max(0, ...rivals.map((rival) => troopsOf(s, rival.id)));
  return `${troopsOf(s, me)}.${strongest}`;
}

/** How far somebody has got, as it is reported. */
export function progress(tally: Tally, s: SavedState, me: PlayerId): StatProgress {
  return {
    seconds: tally.seconds,
    played: Math.round(tally.played),
    quiet: Math.round(tally.quiet + deadAir(tally, s)),
    foes: tally.foes,
    map: s.place ? s.place.join() : null,
    picks: tally.picks,
    tempers: tally.tempers,
    beat: tally.beat ?? null,
    two: tally.two ?? null,
    acts: tally.acts || 0,
    stand: troopBalance(s, me),
    story: tally.story.join(';').slice(0, STORY_LENGTH),
  };
}
