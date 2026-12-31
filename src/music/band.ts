// The band: which piece plays, and what everybody plays of it at each step.
import { SETS, SONGS } from '../songs.ts';
import type { SetName, Song, SongName } from '../songs.ts';
import { each, spread } from './chance.ts';
import type { Desk } from './desk.ts';
import type { Instruments } from './instruments.ts';
import { KEYS } from './pitch.ts';
import type { Tones } from './tones.ts';
import type { AccentName, Answer, Answers, ChordNote, Lead, LeadName, Mood } from './types.ts';

export function makeBand(
  { rnd, tone, now, echo }: Desk,
  { tick }: Tones,
  {
    mallet,
    glass,
    bass,
    pad,
    kick,
    timp,
    snare,
    roll,
    brass,
    chug,
    flute,
    whistle,
    strings,
    pluck,
    choir,
    tom,
    anvil,
    wood,
  }: Instruments,
  ANSWER: Answers,
  breathe: (t: number, m: Mood, night: number) => void,
) {
  // Phrases are written once, repeated, then rewritten: repetition is what makes it a tune. These murmur under the written tunes.
  let tune: (number | null)[] = []; // a note of the chord for each step of a bar, or a rest
  let high: (number | null)[] = []; // the same for the glass above it, over fewer steps, so that the two drift apart
  function write(size: number, L: number) {
    let at = 1 + Math.floor(rnd() * 3);
    const on = spread(Math.min(L - 2, 5 + Math.round(size * 4)), L);
    const turn = Math.floor(rnd() * 4);
    tune = on.map((_, i) => {
      if (!on[(i + turn) % L]) return null;
      at = Math.max(0, Math.min(7, at + Math.floor(rnd() * 5) - 2));
      return at;
    });
    const h = spread(2 + Math.round(size * 2), 28 - L);
    high = h.map((x) => (x ? 2 + Math.floor(rnd() * 3) : null));
  }
  // Which piece, and since when. A piece makes way at the end of a phrase once a new day has come, or when the war changes character.
  let from = 0; // the step at which it began
  let day = 0;
  let set: SetName | '' = '';
  let bag: SongName[] = []; // the pieces of the set still to come, the next one last
  let turnOf = 0; // where in its round of three this piece begins: twice with its tune, once without
  let notes = new Map<number, [pitch: number, steps: number]>(); // its tune, by step
  let voice: LeadName | null = null; // who plays it now, or null while it rests
  function choose(n: number, m: Mood) {
    const k = n - from;
    const bars = now.piece ? k / now.piece.len : 0;
    const want = m.set! in SETS ? m.set! : 'war'; // a missing set is not in there
    const only: Song | undefined = SONGS[m.song!]; // nor is a missing song
    if (now.piece && (m.calm || bars % 1)) return;
    if (only) {
      if (now.piece === only) return;
    } else if (
      now.piece &&
      want === set &&
      (bars % 2 || bars < 8 || (day === m.day ? bars < 40 : false) || SETS[want].length < 2)
    ) {
      return;
    }
    if (want !== set) {
      set = want;
      bag = [...SETS[want]].reverse();
      for (let i = bag.length - 2; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
    }
    if (!bag.length) {
      bag = [...SETS[want]];
      for (let i = bag.length - 1; i > 0; i--) {
        const j = Math.floor(rnd() * (i + 1));
        [bag[i], bag[j]] = [bag[j], bag[i]];
      }
      if (SONGS[bag[bag.length - 1]] === now.piece) bag.reverse();
    }
    now.piece = only || SONGS[bag.pop()!];
    from = n;
    day = m.day;
    turnOf = Math.floor(rnd() * 2);
    now.beat = 15 / now.piece.bpm;
    echo.delayTime.setTargetAtTime(now.beat * 3, now.t, 0.2);
    notes = new Map(now.piece.tune.map(([at, p, d]): [number, [number, number]] => [at, [p, d]]));
    voice = null;
  }
  const accents: [name: AccentName, detail: unknown][] = []; // for the next step
  // The tune: soft voices while it is quiet, brass once it is loud
  const LEAD: Record<LeadName, Lead> = {
    flute: (t, m, v, d) => flute(t, m + 12, v * 0.8, d),
    whistle: (t, m, v, d) => whistle(t, m + 12, v * 0.55, d),
    glass: (t, m, v) => glass(t, m + 12, v * 1.1, 0.25),
    pluck: (t, m, v) => {
      pluck(t, m, v * 1.9, 0.25);
      pluck(t + 0.012, m + 12, v * 0.6, 0.5);
    },
    strings,
    horn: (t, m, v, d) => brass(t, m, v * 0.75, d, 0.25),
    brass: (t, m, v, d) => {
      brass(t, m, v, d, 0.25);
      strings(t, m + 12, v * 0.55, d);
    },
  };
  // What a sign in the text of a drum or bass means: how hard, which pitch, how loud
  const hit = (c: string) => (c > '0' && c <= '9' ? +c / 9 : 0);
  const deg = (c: string, root: number) => ({ r: 0, f: 7, o: 12 })[c.toLowerCase() as 'r' | 'f' | 'o'] + root; // songs.ts writes no other
  const loud = (c: string) => (c < 'a' ? 1 : 0.62);
  // Plays one step in the mood `m`, and says how long it lasts
  function step(n: number, t: number, m: Mood): number {
    now.t = t;
    choose(n, m);
    const k = n - from;
    // `choose` has seen to it that there is a piece
    const L = now.piece!.len;
    const at = k % L;
    const bar = Math.floor(k / L);
    const chord = now.piece!.chords[Math.floor(bar / now.piece!.hold) % now.piece!.chords.length];
    const night = m.night || 0;
    const half = k % (L * 2);
    if (k % (L * 8) === 0) write(m.size, L);
    if (half === 0) now.key = KEYS[m.day % 7];
    const note: ChordNote = (i) => chord[i % 5] + 12 * Math.floor(i / 5) + now.key;
    const lift = m.calm ? 0.45 : 1;
    const root = chord[0] + now.key;
    now.note = note;
    now.root = root;
    const hot = m.calm ? 0 : m.heat;
    const force = m.calm ? 0 : Math.min(1, 0.2 + m.size * 0.45 + hot * 0.7) * (1 - 0.4 * night * (1 - hot)); // how much of the army is playing
    if (at === 0 && bar % now.piece!.hold === 0) {
      const d = now.piece!.hold * L * now.beat;
      pad(
        t,
        chord.slice(1).map((x) => x + now.key),
        now.piece!.dark ? 0.032 : 0.026,
        d,
      );
      if (now.piece!.choir && !m.calm && (force > 0.35 || night > 0.5)) {
        choir(t, [note(1), note(2), note(3)], 0.03 + 0.04 * force, d);
      }
    }
    if (half === 0) {
      const part = (Math.floor(bar / 8) + turnOf) % 3;
      voice =
        m.calm || (part === 2 && hot < 0.5)
          ? null
          : hot > 0.45
            ? 'brass'
            : now.piece!.lead[part === 1 && night < 0.5 && force > 0.3 ? 1 : 0];
    } // every third time round the tune rests
    if (n >= now.solo) {
      const sung = notes.get(k % (L * 8));
      if (voice && sung) {
        LEAD[voice](
          t,
          sung[0] + now.key,
          voice === 'brass' ? 0.05 + 0.03 * force : 0.05 + 0.02 * force,
          sung[1] * now.beat * 0.92,
        );
      }
      const under = lift * (voice ? 0.6 : 1);
      if (tune[at] !== null) {
        mallet(
          t,
          note(tune[at]) + 12,
          (at % 4 ? 0.08 : 0.12) * under * (1 - hot * 0.35),
          at % 2 ? 0.28 : -0.22,
        );
      }
      const h = high[n % high.length];
      if (h !== null && bar % 4 > 1) glass(t, note(h) + 12, 0.032 * under, 0.5 * Math.sin(n * 0.7));
      const b = now.piece!.bass[at];
      if (b !== '.' && (!m.calm || b < 'a')) {
        bass(t, deg(b, root) - 12, (b < 'a' ? 0.21 : 0.12) * (1 - 0.35 * hot), (b < 'a' ? 6 : 3) * now.beat);
      }
      if (!m.calm) {
        const d = now.piece!.timp[at];
        if (d !== '.') timp(t, deg(d, root), (0.1 + 0.12 * force) * loud(d) * 1.15); // left, right
        if (hot > 0.45 && at % 8 === 6) timp(t, root, 0.14 * hot);
        const s = hit(now.piece!.snare[at]) * (0.012 + 0.075 * force);
        if (s && (force > 0.35 || at % 4 === 0)) snare(t, s);
        const c = now.piece!.toms?.[at] || '.';
        if (c !== '.') tom(t, 'abc'.indexOf(c.toLowerCase()), (0.07 + 0.16 * force) * loud(c));
        if (now.piece!.hats && force > 0.3) {
          const e = hit(now.piece!.hats[at]);
          if (e) tick(t, e * (0.03 + 0.05 * force), 0.5, 8200, 0.045);
        }
        if (now.piece!.anvil) {
          const e = hit(now.piece!.anvil[at]);
          if (e) anvil(t, e * (0.02 + 0.025 * force), 0.5, 1240, 0.3);
        }
        if (now.piece!.clock && at % 2 === 0) wood(t, at % 4 ? 1500 : 1900, 0.035, -0.5);
        if (hot > 0.3 && bar % 4 === 3 && at === L - 8) roll(t, 8, 0.07 * hot); // into the next phrase
        if (force > 0.4 && (hot > 0.7 || (!voice && (hot > 0.3 || !(bar & 2))))) {
          for (const [when, i, long] of now.piece!.call) {
            if (when === half) {
              const v = 0.045 + 0.055 * force;
              brass(t, note(i) - (voice ? 12 : 0), v * (voice ? 0.7 : 1), long * now.beat * 0.85);
              if (hot > 0.35 && !voice) brass(t, note(i) - 12, v * 0.9, long * now.beat * 0.85, 0.25);
            }
          }
        }
        const drive = Math.max(hot, now.piece!.urgent ? 0.5 : 0);
        const g = now.piece!.chug[at];
        if (drive > 0.15 && g !== '.') chug(t, deg(g, root), 0.08 * loud(g) * drive);
        if (hot > 0.3 && at % 4 === 0) kick(t, 0.2 * hot);
        if (m.march && at % 4 === 0) {
          for (let i = 0; i < 3; i++) {
            tick(
              t + i * 0.013 + rnd() * 0.012,
              0.13 * m.march,
              i * 0.25 - 0.25,
              at % 8 ? 420 : 340,
              0.07,
              0.3,
            );
          }
        } // boots, in time with the drums
      }
    }
    // `accent` below takes only a detail that belongs to its name, so any recipe can be handed what waits with its name. So it is with `touch` and `fx`
    each(accents.splice(0), ([a, d]) => (ANSWER[a] as Answer | undefined)?.(t, n, note, root, d));
    if (n % 4 === 0) breathe(t, m, night);
    tone.frequency.setTargetAtTime(
      m.calm && n >= now.open ? 750 : (5200 + m.heat * 6000) * (1 - 0.25 * night),
      t,
      0.25,
    );
    return now.beat;
  }

  return { accents, step };
}
