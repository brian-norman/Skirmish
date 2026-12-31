// Checks a report about a war (`StatReport` in src/protocol.ts), and turns it into a row to store. It came from the network and can be anything,
// so nothing gets into the row that was not looked at, and what a report has besides is left out.
import type { StatEnd, StatProgress, StatReport, Unchecked } from '../src/protocol.ts';
import { isWholeNumber } from './checks.ts';
import type { Row } from './stat-table.ts';

/** How long a report may be: in bytes by what its header says, and then in letters. */
const LONGEST_REPORT = 4000;

const MODES = ['first', 'solo', 'campaign', 'online', 'teams'];
const LEVELS = ['easy', 'normal', 'hard'];
const DEVICES = ['phone', 'tablet', 'desktop'];
const QUITS = ['hidden', 'menu', 'new'];

const MOST_PEOPLE = 8;
const MOST_RIVALS = 7;
const MOST_DAYS = 9999;
/** The most seconds, orders, duels won or buildings taken that make sense. */
const HIGHEST_COUNT = 1e6;

/** A check for one kind of text. */
const matching =
  (pattern: RegExp) =>
  (value: unknown): value is string =>
    typeof value === 'string' && pattern.test(value);
/** A check for one of a few words. */
const oneOf =
  (words: string[]) =>
  (value: unknown): value is string =>
    typeof value === 'string' && words.includes(value);

const isRandomNumber = matching(/^[a-z0-9]{8,32}$/);
const isMode = oneOf(MODES);
const isLevel = oneOf(LEVELS);
const isDevice = oneOf(DEVICES);
const isQuit = oneOf(QUITS);
const isMission = matching(/^[a-z]{1,20}$/);
const isMap = matching(/^[a-z]{1,12},[a-z]{1,12}$/);
const isPicks = matching(/^([bcws]{2}){0,40}$/);
const isStory = matching(/^[0-9a-z.,;]{0,3000}$/);
const isTempers = matching(/^[a-z]{1,12}(,[a-z]{1,12}){0,6}$/);
const isTemper = matching(/^[a-z]{1,12}$/);
const isLastTwo = matching(/^\d{1,6}\.\d{1,4}\.\d{1,4}$/);
const isStand = matching(/^\d{1,4}\.\d{1,4}$/);

const isCount = (value: unknown): value is number => isWholeNumber(value, 0, HIGHEST_COUNT);
const isBoolean = (value: unknown): value is boolean => typeof value === 'boolean';

/** Missing, or null, or right. */
const isMissingOr = <Kind>(
  value: unknown,
  isRight: (value: unknown) => value is Kind,
): value is Kind | null | undefined => value == null || isRight(value);

/** The columns about the war itself, and how it was left, which any report may fill in. */
type WhatColumns = Pick<
  Row,
  'war' | 'player' | 'mode' | 'people' | 'rivals' | 'level' | 'mission' | 'device' | 'quit'
>;
/** The columns about how it went so far. */
type ProgressColumns = Pick<
  Row,
  | 'seconds'
  | 'played'
  | 'quiet'
  | 'foes'
  | 'map'
  | 'picks'
  | 'story'
  | 'tempers'
  | 'beat'
  | 'two'
  | 'acts'
  | 'stand'
>;
/** The columns about how it ended. */
type EndColumns = Pick<Row, 'ended' | 'won' | 'days' | 'kills' | 'taken' | 'gave'>;

const NO_PROGRESS: ProgressColumns = {
  seconds: null,
  played: null,
  quiet: null,
  foes: null,
  map: null,
  picks: null,
  story: null,
  tempers: null,
  beat: null,
  two: null,
  acts: null,
  stand: null,
};
const NO_END: EndColumns = { ended: null, won: null, days: null, kills: null, taken: null, gave: null };

/** Is a report too long, going by its `content-length`? Without that header this is false, and only the length of the text decides. */
export const saysTooLong = (contentLength: string | null): boolean =>
  !(Number(contentLength) <= LONGEST_REPORT);

/** Reads the text of a report that arrived at `now`, in seconds since 1970. Null if it is too long or makes no sense. */
export function readReport(text: string, now: number): Row | null {
  if (text.length > LONGEST_REPORT) return null;
  try {
    return rowOf(JSON.parse(text), now);
  } catch {
    return null;
  }
}

/** What a browser sent, as a row to store, or null if it makes no sense. */
export function rowOf(value: unknown, now: number): Row | null {
  if (!value || typeof value !== 'object') return null;
  const report: Unchecked<StatReport> = value;
  const what = whatIn(report);
  const progress = report.so == null ? NO_PROGRESS : progressIn(report.so);
  const end = report.end == null ? NO_END : endIn(report.end, now);
  if (!what || !progress || !end) return null;
  return { ...what, started: now, ...progress, ...end };
}

/** Which war it was, and how it was left, or null if that makes no sense. */
function whatIn(report: Unchecked<StatReport>): WhatColumns | null {
  const { war, player, mode, people, rivals, level, mission, device, quit } = report;
  if (!isRandomNumber(war) || !isRandomNumber(player) || !isMode(mode)) return null;
  if (!isWholeNumber(people, 1, MOST_PEOPLE) || !isWholeNumber(rivals, 1, MOST_RIVALS)) return null;
  if (people > rivals + 1) return null;
  if (!isMissingOr(level, isLevel) || !isMissingOr(mission, isMission)) return null;
  // A page from before these were sent has none.
  if (!isMissingOr(device, isDevice) || !isMissingOr(quit, isQuit)) return null;
  return {
    war,
    player,
    mode,
    people,
    rivals,
    level: level ?? null,
    mission: mission ?? null,
    device: device ?? null,
    quit: quit ?? null,
  };
}

/** How it went so far, or null if that makes no sense. */
function progressIn(progress: Unchecked<StatProgress>): ProgressColumns | null {
  const { seconds, played, quiet, foes, map, picks, story, tempers, beat, two, acts, stand } = progress;
  if (!isCount(seconds) || !isCount(played) || !isCount(quiet)) return null;
  if (!isWholeNumber(foes, 0, MOST_RIVALS)) return null;
  if (!isMissingOr(map, isMap) || !isPicks(picks) || !isStory(story)) return null;
  // A page from before these were sent has none.
  if (!isMissingOr(tempers, isTempers) || !isMissingOr(beat, isTemper) || !isMissingOr(two, isLastTwo)) {
    return null;
  }
  if (!isMissingOr(acts, isCount) || !isMissingOr(stand, isStand)) return null;
  return {
    seconds,
    played,
    quiet,
    foes,
    map: map ?? null,
    picks,
    story,
    tempers: tempers ?? null,
    beat: beat ?? null,
    two: two ?? null,
    acts: acts ?? null,
    stand: stand ?? null,
  };
}

/** How it ended, just now, or null if that makes no sense. */
function endIn(end: Unchecked<StatEnd>, now: number): EndColumns | null {
  const { won, days, kills, taken, gave } = end;
  if (!isBoolean(won) || !isWholeNumber(days, 1, MOST_DAYS)) return null;
  if (!isCount(kills) || !isCount(taken) || !isMissingOr(gave, isBoolean)) return null;
  return { ended: now, won: Number(won), days, kills, taken, gave: gave == null ? null : Number(gave) };
}
