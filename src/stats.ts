// Tells the server (worker/stats.ts) when a war starts and how it ends. Anonymous: a random number stands for this browser, and nothing about the
// person is sent. stats/tally.ts counts what happens in a war, and stats/sending.ts sends the reports.
import type { Level, StatEnd, StatReport } from './protocol.ts';
import type { Piece, PlayerId, SavedState, State } from './sim/types.ts';
import { randomNumber, send } from './stats/sending.ts';
import { countFrame, newTally, noteOrder, notePick, progress } from './stats/tally.ts';
import type { Tally } from './stats/tally.ts';

/** What is known of a war when it starts. `StatReport` says what each is. */
export interface WarFacts extends Pick<StatReport, 'mode' | 'people' | 'rivals'> {
  /** A random number for the war. Online everyone in it shares one, and otherwise it is made here. */
  war?: string;
  /** The difficulty, or null where nobody chose one. */
  level: Level | null;
  /** The mission of the campaign, or null in any other war. */
  mission: string | null;
}
/** What this page knows about a war for the statistics. Plain data, saved with the war so that it is not counted twice. */
export interface War extends WarFacts {
  war: string;
  /** Who this person is in `State.players`. Never sent. Missing before the first frame, and from wars saved by older versions. */
  me?: PlayerId;
  /** Missing before the first frame. */
  seen?: Tally;
  /** The end has been reported. */
  done?: boolean;
}

/** The statistics of the wars on this page. */
export const Stats = {
  /**
   * Called every frame of a war. Keeps count, in the war itself. `dt`: the real seconds that this person spent on the frame, 0 while the war is
   * paused.
   */
  watch(war: War | null, s: State, me: PlayerId, dt: number): void {
    if (!war || war.done) return;
    war.me = me;
    war.seen ||= newTally(s);
    countFrame(war.seen, s, me, dt);
  },
  /** The morning card somebody took, and the one they left. */
  pick(war: War | null, took: Piece, left: Piece): void {
    if (war?.seen) notePick(war.seen, took, left);
  },
  /** An order that was carried out. */
  act(war: War | null): void {
    if (war?.seen) noteOrder(war.seen);
  },
  /**
   * Somebody leaves and may not come back: say how far they got, and how they left (`StatReport.quit`). Looking away from the page is told at most
   * once a day of the war.
   */
  away(war: War | null | undefined, s: SavedState, quit: NonNullable<StatReport['quit']>): void {
    if (!war?.seen || war.done) return;
    if (quit === 'hidden') {
      if (s.day < (war.seen.told ?? 0)) return;
      war.seen.told = s.day + 1;
    }
    const { seen, me = 0, ...facts } = war;
    send({ ...facts, quit, so: progress(seen, s, me) });
  },
  /** A war starts. Returns what is to be saved with it, as plain data. */
  start(facts: WarFacts): War {
    const war = { war: randomNumber(), ...facts };
    send(war);
    return war;
  },
  /** Once a war is over for this person. */
  end(war: War | null, end: StatEnd, s?: State): void {
    if (!war || war.done) return;
    war.done = true;
    const { done, seen, me = 0, ...facts } = war;
    send({ ...facts, end, so: s && seen && progress(seen, s, me) });
  },
};
