// The band: which piece plays, and what everybody plays of it at each step.
import { SETS, SONGS } from '../songs.ts';
import type { SetName, Song, SongName } from '../songs.ts';
import { each, evenHits } from './chance.ts';
import type { Desk } from './desk.ts';
import type { Instruments } from './instruments.ts';
import { KEY_OF_DAY } from './pitch.ts';
import type { Tones } from './tones.ts';
import type { AccentName, Answer, Answers, ChordNote, Lead, LeadName, Mood } from './types.ts';

export function createBand(
  { random, toneFilter, sounding, echo }: Desk,
  { playNoise }: Tones,
  {
    mallet,
    glass,
    bass,
    pad,
    kick,
    timpani,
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
  ACCENTS: Answers,
  playAir: (t: number, m: Mood, night: number) => void,
) {
  // Phrases are written once, repeated, then rewritten: repetition is what makes it a tune. These murmur under the written tunes.
  let murmur: (number | null)[] = []; // a note of the chord for each step of a bar, or a rest
  let glimmer: (number | null)[] = []; // the same for the glass above it, over fewer steps, so that the two drift apart
  function writeMurmur(size: number, L: number) {
    let at = 1 + Math.floor(random() * 3);
    const on = evenHits(Math.min(L - 2, 5 + Math.round(size * 4)), L);
    const turn = Math.floor(random() * 4);
    murmur = on.map((_, i) => {
      if (!on[(i + turn) % L]) return null;
      at = Math.max(0, Math.min(7, at + Math.floor(random() * 5) - 2));
      return at;
    });
    const h = evenHits(2 + Math.round(size * 2), 28 - L);
    glimmer = h.map((x) => (x ? 2 + Math.floor(random() * 3) : null));
  }
  // Which piece, and since when. A piece makes way at the end of a phrase once a new day has come, or when the war changes character.
  let pieceStart = 0; // the step at which it began
  let day = 0;
  let setName: SetName | '' = '';
  let comingUp: SongName[] = []; // the pieces of the set still to come, the next one last
  let firstPart = 0; // where in its round of three this piece begins: twice with its tune, once without
  let tuneNotes = new Map<number, [pitch: number, steps: number]>(); // its tune, by step
  let lead: LeadName | null = null; // who plays it now, or null while it rests
  function choosePiece(n: number, m: Mood) {
    const k = n - pieceStart;
    const bars = sounding.piece ? k / sounding.piece.len : 0;
    const want = m.set! in SETS ? m.set! : 'war'; // a missing set is not in there
    const only: Song | undefined = SONGS[m.song!]; // nor is a missing song
    if (sounding.piece && (m.calm || bars % 1)) return;
    if (only) {
      if (sounding.piece === only) return;
    } else if (
      sounding.piece &&
      want === setName &&
      (bars % 2 || bars < 8 || (day === m.day ? bars < 40 : false) || SETS[want].length < 2)
    ) {
      return;
    }
    if (want !== setName) {
      setName = want;
      comingUp = [...SETS[want]].reverse();
      for (let i = comingUp.length - 2; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [comingUp[i], comingUp[j]] = [comingUp[j], comingUp[i]];
      }
    }
    if (!comingUp.length) {
      comingUp = [...SETS[want]];
      for (let i = comingUp.length - 1; i > 0; i--) {
        const j = Math.floor(random() * (i + 1));
        [comingUp[i], comingUp[j]] = [comingUp[j], comingUp[i]];
      }
      if (SONGS[comingUp[comingUp.length - 1]] === sounding.piece) comingUp.reverse();
    }
    sounding.piece = only || SONGS[comingUp.pop()!];
    pieceStart = n;
    day = m.day;
    firstPart = Math.floor(random() * 2);
    sounding.beat = 15 / sounding.piece.bpm;
    echo.delayTime.setTargetAtTime(sounding.beat * 3, sounding.t, 0.2);
    tuneNotes = new Map(sounding.piece.tune.map(([at, p, d]): [number, [number, number]] => [at, [p, d]]));
    lead = null;
  }
  const waiting: [name: AccentName, detail: unknown][] = []; // for the next step
  // The tune: soft voices while it is quiet, brass once it is loud
  const LEADS: Record<LeadName, Lead> = {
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
  const hardnessOf = (c: string) => (c > '0' && c <= '9' ? +c / 9 : 0);
  const pitchOfSign = (c: string, root: number) =>
    ({ r: 0, f: 7, o: 12 })[c.toLowerCase() as 'r' | 'f' | 'o'] + root; // songs.ts writes no other
  const loudnessOfSign = (c: string) => (c < 'a' ? 1 : 0.62);
  // Plays one step in the mood `m`, and says how long it lasts
  function playStep(n: number, t: number, m: Mood): number {
    sounding.t = t;
    choosePiece(n, m);
    const k = n - pieceStart;
    // `choose` has seen to it that there is a piece
    const L = sounding.piece!.len;
    const at = k % L;
    const bar = Math.floor(k / L);
    const chord =
      sounding.piece!.chords[Math.floor(bar / sounding.piece!.hold) % sounding.piece!.chords.length];
    const night = m.night || 0;
    const half = k % (L * 2);
    if (k % (L * 8) === 0) writeMurmur(m.size, L);
    if (half === 0) sounding.key = KEY_OF_DAY[m.day % 7];
    const note: ChordNote = (i) => chord[i % 5] + 12 * Math.floor(i / 5) + sounding.key;
    const lift = m.calm ? 0.45 : 1;
    const root = chord[0] + sounding.key;
    sounding.note = note;
    sounding.root = root;
    const hot = m.calm ? 0 : m.heat;
    const force = m.calm ? 0 : Math.min(1, 0.2 + m.size * 0.45 + hot * 0.7) * (1 - 0.4 * night * (1 - hot)); // how much of the army is playing
    if (at === 0 && bar % sounding.piece!.hold === 0) {
      const d = sounding.piece!.hold * L * sounding.beat;
      pad(
        t,
        chord.slice(1).map((x) => x + sounding.key),
        sounding.piece!.dark ? 0.032 : 0.026,
        d,
      );
      if (sounding.piece!.choir && !m.calm && (force > 0.35 || night > 0.5)) {
        choir(t, [note(1), note(2), note(3)], 0.03 + 0.04 * force, d);
      }
    }
    if (half === 0) {
      const part = (Math.floor(bar / 8) + firstPart) % 3;
      lead =
        m.calm || (part === 2 && hot < 0.5)
          ? null
          : hot > 0.45
            ? 'brass'
            : sounding.piece!.lead[part === 1 && night < 0.5 && force > 0.3 ? 1 : 0];
    } // every third time round the tune rests
    if (n >= sounding.soloUntil) {
      const sung = tuneNotes.get(k % (L * 8));
      if (lead && sung) {
        LEADS[lead](
          t,
          sung[0] + sounding.key,
          lead === 'brass' ? 0.05 + 0.03 * force : 0.05 + 0.02 * force,
          sung[1] * sounding.beat * 0.92,
        );
      }
      const under = lift * (lead ? 0.6 : 1);
      if (murmur[at] !== null) {
        mallet(
          t,
          note(murmur[at]) + 12,
          (at % 4 ? 0.08 : 0.12) * under * (1 - hot * 0.35),
          at % 2 ? 0.28 : -0.22,
        );
      }
      const h = glimmer[n % glimmer.length];
      if (h !== null && bar % 4 > 1) glass(t, note(h) + 12, 0.032 * under, 0.5 * Math.sin(n * 0.7));
      const b = sounding.piece!.bass[at];
      if (b !== '.' && (!m.calm || b < 'a')) {
        bass(
          t,
          pitchOfSign(b, root) - 12,
          (b < 'a' ? 0.21 : 0.12) * (1 - 0.35 * hot),
          (b < 'a' ? 6 : 3) * sounding.beat,
        );
      }
      if (!m.calm) {
        const d = sounding.piece!.timp[at];
        if (d !== '.') timpani(t, pitchOfSign(d, root), (0.1 + 0.12 * force) * loudnessOfSign(d) * 1.15); // left, right
        if (hot > 0.45 && at % 8 === 6) timpani(t, root, 0.14 * hot);
        const s = hardnessOf(sounding.piece!.snare[at]) * (0.012 + 0.075 * force);
        if (s && (force > 0.35 || at % 4 === 0)) snare(t, s);
        const c = sounding.piece!.toms?.[at] || '.';
        if (c !== '.') tom(t, 'abc'.indexOf(c.toLowerCase()), (0.07 + 0.16 * force) * loudnessOfSign(c));
        if (sounding.piece!.hats && force > 0.3) {
          const e = hardnessOf(sounding.piece!.hats[at]);
          if (e) playNoise(t, e * (0.03 + 0.05 * force), 0.5, 8200, 0.045);
        }
        if (sounding.piece!.anvil) {
          const e = hardnessOf(sounding.piece!.anvil[at]);
          if (e) anvil(t, e * (0.02 + 0.025 * force), 0.5, 1240, 0.3);
        }
        if (sounding.piece!.clock && at % 2 === 0) wood(t, at % 4 ? 1500 : 1900, 0.035, -0.5);
        if (hot > 0.3 && bar % 4 === 3 && at === L - 8) roll(t, 8, 0.07 * hot); // into the next phrase
        if (force > 0.4 && (hot > 0.7 || (!lead && (hot > 0.3 || !(bar & 2))))) {
          for (const [when, i, long] of sounding.piece!.call) {
            if (when === half) {
              const v = 0.045 + 0.055 * force;
              brass(t, note(i) - (lead ? 12 : 0), v * (lead ? 0.7 : 1), long * sounding.beat * 0.85);
              if (hot > 0.35 && !lead) brass(t, note(i) - 12, v * 0.9, long * sounding.beat * 0.85, 0.25);
            }
          }
        }
        const drive = Math.max(hot, sounding.piece!.urgent ? 0.5 : 0);
        const g = sounding.piece!.chug[at];
        if (drive > 0.15 && g !== '.') chug(t, pitchOfSign(g, root), 0.08 * loudnessOfSign(g) * drive);
        if (hot > 0.3 && at % 4 === 0) kick(t, 0.2 * hot);
        if (m.march && at % 4 === 0) {
          for (let i = 0; i < 3; i++) {
            playNoise(
              t + i * 0.013 + random() * 0.012,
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
    each(waiting.splice(0), ([a, d]) => (ACCENTS[a] as Answer | undefined)?.(t, n, note, root, d));
    if (n % 4 === 0) playAir(t, m, night);
    toneFilter.frequency.setTargetAtTime(
      m.calm && n >= sounding.brightUntil ? 750 : (5200 + m.heat * 6000) * (1 - 0.25 * night),
      t,
      0.25,
    );
    return sounding.beat;
  }

  return { waiting, playStep };
}
