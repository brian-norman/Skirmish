// The pieces of music, as plain data. music.ts plays them.
// All are written on D and moved to the key of the day. Everything counts in sixteenths.
// 'D4 6 E4 2 - 8' is a D for six sixteenths, an E for two, and a rest of eight.
import type { CharacterId } from './campaign/state.ts';

/** A note of a tune: when it starts, how high it is (60 is the C in the middle of a piano) and how long it lasts. */
type Note = [at: number, pitch: number, length: number];
/** A tune, in the order it is played. `size` is how long it is, rests included. */
type Melody = Note[] & { size: number };
/** Five pitches, the bass note first. */
type Chord = [number, number, number, number, number];
/** Who plays a tune, an instrument of music.ts. */
type Lead = 'flute' | 'horn' | 'pluck' | 'strings' | 'whistle' | 'glass';
/** What a piece says that is played as it is written. One letter or number in `snare`, `timp` and the like stands for a sixteenth, and a dot for silence. */
interface Arrangement {
  /** Beats a minute, a beat being four sixteenths. */
  bpm: number;
  /** Sixteenths in a bar. */
  len: number;
  /** Bars per chord. */
  hold: number;
  /** Who plays the tune while it is quiet, and when it warms up. */
  lead: [quiet: Lead, warm: Lead];
  /** The low brass, over two bars: when, which note of the chord, and how long. */
  call: [at: number, note: number, length: number][];
  /** 1 to 9 for how hard, as in `hats` and `anvil`. */
  snare: string;
  hats?: string;
  anvil?: string;
  /** a, b and c from low to high, capitals louder. */
  toms?: string;
  /** Kettledrums: r the root of the chord, f its fifth and o the octave, capitals louder. The same in `bass` and `chug`. */
  timp: string;
  bass: string;
  /** The low strings that keep it going. */
  chug: string;
  /** It is in a major key. */
  major?: boolean;
  /** Voices join in. */
  choir?: boolean;
  /** The chords held under it are louder. */
  dark?: boolean;
  /** Something is at stake: it never settles down. */
  urgent?: boolean;
  /** A hammer keeps time. */
  clock?: boolean;
}
/** A piece as it is written down here. */
interface Sheet extends Arrangement {
  /** The names of its chords. */
  chords: string;
  /** Eight bars, as notes with their lengths. */
  tune: string;
}
/** A piece, ready to be played. */
export interface Song extends Arrangement {
  name: string;
  chords: Chord[];
  tune: Melody;
}
/** The pieces there are. */
export type SongName =
  'march' | 'ride' | 'road' | 'ford' | 'watch' | 'drums' | 'mason' | 'mail' | 'waltz' | 'stand' | 'last';
/** Which pieces take turns: in an ordinary war, in its endgame, in a last stand, and for each character of the campaign. */
export type SetName = 'war' | 'last' | 'stand' | CharacterId;

const NOTE: Record<string, number> = { C: 0, D: 2, E: 4, F: 5, G: 7, A: 9, B: 11 };
const pitch = (p: string) => {
  const [, l, a, o] = /^([A-G])([#b]?)(\d)$/.exec(p)!; // every note below is written like that
  return 12 * (+o + 1) + NOTE[l] + (a === '#' ? 1 : a === 'b' ? -1 : 0);
};
const line = (text: string): Melody => {
  const w = text.replace(/\|/g, ' ').trim().split(/\s+/);
  const out: Note[] = [];
  let at = 0;
  for (let i = 0; i < w.length; i += 2) {
    const d = +w[i + 1];
    if (w[i] !== '-') out.push([at, pitch(w[i]), d]);
    at += d;
  }
  return Object.assign(out, { size: at });
};
// Each chord starts with its bass note. The rest are what the accompaniment and the answers pick from.
const CHORD: Record<string, Chord> = {
  Dm: [50, 57, 62, 65, 69],
  Bb: [46, 53, 58, 62, 65],
  Gm: [43, 50, 58, 62, 67],
  A: [45, 52, 57, 61, 64],
  F: [41, 53, 57, 60, 65],
  C: [48, 55, 60, 64, 67],
  G: [43, 50, 59, 62, 67],
  D: [50, 57, 62, 66, 69],
  Am: [45, 52, 57, 60, 64],
  Bm: [47, 54, 59, 62, 66],
  Eb: [51, 58, 63, 67, 70],
  Cm: [48, 55, 60, 63, 67],
  D5: [50, 57, 62, 69, 74],
  C5: [48, 55, 60, 67, 72],
};

// len: sixteenths in a bar. hold: bars per chord. tune: eight bars. lead: who plays it while quiet, and when it warms up.
// Drums, one bar, 1-9 for how hard: snare, hats, anvil. toms: a b c from low to high. timp, bass, chug: r root, f fifth, o octave; capitals are louder.
// call: the low brass, over two bars: when, which chord note, how long.
const SONGS = {
  march: {
    bpm: 100,
    len: 16,
    hold: 2,
    chords: 'Dm Bb Gm A',
    lead: ['flute', 'horn'], // the theme of the game
    tune: 'D4 6 E4 2 F4 8 | A4 6 F4 2 D4 8 | Bb3 6 D4 2 F4 8 | F4 4 E4 4 D4 8 | G4 6 F4 2 D4 8 | Bb3 4 C4 4 D4 8 | E4 6 C#4 2 A3 8 | A3 4 B3 4 C#4 8',
    call: [
      [0, 0, 6],
      [6, 1, 2],
      [8, 2, 8],
      [16, 3, 6],
      [22, 2, 2],
      [24, 1, 8],
    ],
    snare: '9..37.339.3.7344',
    timp: 'R.......f.......',
    bass: 'R.........r.....',
    chug: 'R.r.r.f.R.r.r.f.',
  },
  ride: {
    bpm: 114,
    len: 16,
    hold: 2,
    chords: 'Dm F C G',
    lead: ['pluck', 'strings'], // at a gallop
    tune: 'A4 4 A4 2 G4 2 F4 4 G4 4 | A4 8 D4 8 | C5 4 C5 2 A4 2 G4 4 A4 4 | F4 12 G4 4 | G4 4 G4 2 A4 2 G4 4 E4 4 | C4 8 E4 8 | D4 4 E4 2 G4 2 B4 4 A4 4 | G4 8 A4 8',
    call: [
      [0, 0, 4],
      [4, 1, 2],
      [6, 1, 2],
      [8, 2, 8],
      [20, 1, 4],
      [24, 2, 8],
    ],
    snare: '6.337.336.337.35',
    hats: '..5...5...5...5.',
    timp: 'R.....r.f.......',
    bass: 'R..rf...R..rf...',
    chug: 'R.rrR.rrF.ffR.rr',
  },
  road: {
    bpm: 92,
    len: 16,
    hold: 1,
    chords: 'D G C G D Bm C A',
    major: true,
    lead: ['whistle', 'horn'], // open country, for once in the sun
    tune: 'F#4 4 A4 4 D5 8 | B4 6 A4 2 G4 8 | E4 4 G4 4 C5 8 | B4 4 A4 2 G4 2 D4 8 | F#4 4 A4 4 D5 6 C#5 2 | D5 4 C#5 2 B4 2 F#4 8 | G4 4 E4 4 G4 8 | A4 12 - 4',
    call: [
      [0, 1, 8],
      [8, 2, 8],
      [16, 2, 12],
      [28, 1, 4],
    ],
    snare: '7...3.3.5...3.33',
    hats: '4.2.4.2.4.2.4.2.',
    timp: 'R...........f...',
    bass: 'R.....r.f.......',
    chug: 'r...f...o...f...',
  },
  ford: {
    bpm: 108,
    len: 12,
    hold: 1,
    chords: 'Dm C Dm Am Bb F Gm A',
    lead: ['whistle', 'pluck'], // a rowing song in six
    tune: 'D4 2 E4 2 F4 2 A4 4 F4 2 | G4 4 E4 2 C4 6 | F4 2 G4 2 A4 2 D5 4 A4 2 | C5 4 A4 2 E4 6 | D5 4 Bb4 2 F4 4 G4 2 | A4 4 F4 2 C4 6 | Bb4 2 A4 2 G4 2 D4 4 G4 2 | A4 2 G4 2 E4 2 C#4 6',
    call: [
      [0, 0, 6],
      [6, 1, 6],
      [12, 2, 4],
      [16, 1, 2],
      [18, 1, 6],
    ],
    snare: '7...3.5...35',
    hats: '5.2.2.5.2.2.',
    timp: 'R.....f.....',
    bass: 'R.....f...r.',
    chug: 'R...r.F...f.',
  },
  watch: {
    bpm: 86,
    len: 16,
    hold: 2,
    chords: 'Dm Eb Dm Cm',
    lead: ['glass', 'strings'],
    choir: true,
    dark: true, // something is out there
    tune: 'D4 12 Eb4 4 | D4 16 | G4 12 F4 4 | Eb4 16 | A4 12 G4 4 | F4 8 E4 8 | Eb4 8 D4 8 | C4 16',
    call: [
      [0, 0, 14],
      [16, 1, 6],
      [22, 0, 10],
    ],
    snare: '4.....2...4.....',
    toms: 'A..a..b.A..a..c.',
    timp: 'R...............',
    bass: 'R...........r...',
    chug: 'r..r..r.r..r..f.',
  },
  drums: {
    bpm: 104,
    len: 16,
    hold: 4,
    chords: 'D5 C5',
    lead: ['pluck', 'pluck'], // a council of drums
    tune: 'D4 2 - 2 F4 2 G4 2 A4 4 C5 4 | A4 2 G4 2 F4 4 D4 8 | D4 2 - 2 F4 2 G4 2 A4 4 D5 4 | C5 2 A4 2 G4 4 A4 8 | C4 2 - 2 E4 2 G4 2 C5 4 D5 4 | C5 2 A4 2 G4 4 E4 8 | C4 2 - 2 E4 2 G4 2 A4 4 G4 4 | E4 2 D4 2 C4 4 D4 8',
    call: [
      [0, 0, 3],
      [6, 0, 3],
      [16, 0, 3],
      [22, 1, 3],
      [28, 0, 4],
    ],
    snare: '3..3..3.3..3.44.',
    hats: '3.533.533.533.55',
    toms: 'A..bA.c.a.bbA.cc',
    timp: 'R.....r.........',
    bass: 'R..r....R..r..f.',
    chug: '................',
  },
  mason: {
    bpm: 80,
    len: 16,
    hold: 1,
    chords: 'Dm Am Bb F Gm Dm Gm A',
    lead: ['pluck', 'horn'],
    clock: true, // patient and exact, with a hammer keeping time
    tune: 'D4 4 F4 4 A4 4 F4 4 | E4 4 A4 4 C5 8 | D5 4 Bb4 4 F4 4 D4 4 | F4 4 A4 4 C4 8 | D4 4 G4 4 Bb4 4 G4 4 | F4 4 A4 4 D4 8 | Bb4 4 G4 4 D4 4 E4 4 | C#4 4 E4 4 A3 8',
    call: [
      [0, 0, 8],
      [8, 1, 8],
      [16, 0, 8],
      [24, 1, 8],
    ],
    snare: '5...3...5...3.3.',
    anvil: '....7.......7.3.',
    timp: 'R.......r.......',
    bass: 'R...r...f...r...',
    chug: 'r.f.o.f.r.f.o.f.',
  },
  mail: {
    bpm: 118,
    len: 16,
    hold: 1,
    chords: 'D G D A D G A D',
    major: true,
    lead: ['horn', 'whistle'], // a post horn, and wheels
    tune: 'D4 2 D4 2 A4 4 D5 4 A4 4 | B4 4 G4 4 D4 8 | D4 2 D4 2 A4 4 F#4 4 D4 4 | E4 8 A3 8 | D5 2 D5 2 A4 4 F#4 4 A4 4 | B4 4 D5 4 G4 8 | A4 4 C#5 4 E4 4 G4 4 | F#4 6 E4 2 D4 8',
    call: [
      [0, 1, 2],
      [2, 1, 2],
      [4, 2, 8],
      [16, 1, 2],
      [18, 1, 2],
      [20, 3, 8],
    ],
    snare: '6.3.5.336.3.5.33',
    hats: '3.4.3.4.3.4.3.4.',
    timp: 'R.......f.......',
    bass: 'R...f...R...f...',
    chug: 'R.r.f.r.R.r.f.r.',
  },
  waltz: {
    bpm: 126,
    len: 12,
    hold: 1,
    chords: 'Dm A Dm Gm Bb F A Dm',
    lead: ['glass', 'strings'], // a ballroom with nobody else in it
    tune: 'D4 4 F4 4 A4 4 | G4 6 F4 2 E4 4 | F4 4 A4 4 D5 4 | D5 6 C5 2 Bb4 4 | Bb4 4 A4 4 F4 4 | A4 6 G4 2 F4 4 | E4 4 G4 4 C#5 4 | D5 8 A4 4',
    call: [
      [0, 0, 4],
      [4, 1, 4],
      [8, 1, 4],
      [12, 2, 8],
      [20, 0, 4],
    ],
    snare: '7...3...3...',
    hats: '....4...4...',
    timp: 'R...........',
    bass: 'R...........',
    chug: '....f...o...',
  },
  stand: {
    bpm: 122,
    len: 16,
    hold: 1,
    chords: 'Dm Dm Eb Eb Dm Bb Gm A',
    lead: ['strings', 'horn'],
    choir: true,
    dark: true,
    urgent: true, // one base left
    tune: 'D4 2 D4 2 D4 4 A4 8 | G4 4 F4 4 D4 8 | Eb4 2 Eb4 2 Eb4 4 Bb4 8 | A4 4 G4 4 Eb4 8 | D4 2 D4 2 D4 4 A4 8 | Bb4 8 D5 8 | D5 4 Bb4 4 G4 8 | A4 8 C#5 8',
    call: [
      [0, 0, 2],
      [2, 0, 2],
      [4, 0, 4],
      [8, 1, 8],
      [16, 1, 4],
      [20, 0, 12],
    ],
    snare: '7.357.357.357555',
    toms: 'A.....a.A...a.b.',
    timp: 'R...r...R...r.r.',
    bass: 'R...R...R...R...',
    chug: 'RrrrRrrrRrrrRrff',
  },
  last: {
    bpm: 106,
    len: 16,
    hold: 2,
    chords: 'Dm Bb F C',
    lead: ['strings', 'horn'],
    choir: true, // two colours left on the map
    tune: 'A4 12 G4 4 | F4 8 A4 8 | Bb4 12 A4 4 | F4 16 | C5 12 Bb4 4 | A4 8 F4 8 | G4 8 A4 8 | E4 12 C4 4',
    call: [
      [0, 0, 12],
      [12, 1, 4],
      [16, 2, 8],
      [24, 1, 8],
    ],
    snare: '9...7.339...7.55',
    toms: 'A.......a.b.c...',
    timp: 'R.....r.R.......',
    bass: 'R.......R...f...',
    chug: 'R.r.R.r.R.r.R.f.',
  },
  // They are written as sheets, and the loop below makes songs of them before anyone else sees them.
} satisfies Record<SongName, Sheet> as unknown as Record<SongName, Song>;
for (const k in SONGS) {
  const p = SONGS[k as SongName];
  p.name = k;
  p.tune = line(p.tune as unknown as string); // still the text of the sheet, as the chords are
  p.chords = (p.chords as unknown as string).split(' ').map((c) => CHORD[c]);
}
// Which pieces take turns, and when. The first is always heard first; the rest come round shuffled. In the campaign the foe's `mind` picks, unless the mission names another (`tune`).
const SETS: Record<SetName, SongName[]> = {
  war: ['march', 'ride', 'road', 'ford', 'watch', 'drums'],
  last: ['last', 'ride', 'march'],
  stand: ['stand'],
  post: ['mail', 'road', 'ride'],
  mason: ['mason', 'watch', 'ford', 'drums'],
  magpie: ['ford', 'ride', 'watch', 'road'],
  bees: ['road', 'ford', 'watch'],
  major: ['march', 'drums', 'ride'],
  duchess: ['waltz', 'last', 'watch', 'march'],
};
export { SONGS, SETS };
