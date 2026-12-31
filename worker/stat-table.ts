// The table of the statistics: its columns, and the SQL that makes it and writes to it. queries.sql has the questions to ask it.

/** Something that a column of the table can hold. */
export type Value = string | number | null;

/** The columns that every table has, in their order. */
const FIRST_COLUMNS = {
  /** A random number for the war. Online everyone in it shares one. */
  war: 'TEXT NOT NULL',
  /** A random number for the browser. */
  player: 'TEXT NOT NULL',
  mode: 'TEXT NOT NULL',
  people: 'INTEGER NOT NULL',
  rivals: 'INTEGER NOT NULL',
  level: 'TEXT',
  mission: 'TEXT',
  /** When the first report of this war arrived, in seconds since 1970. */
  started: 'INTEGER NOT NULL',
  /** When it ended. Null until it has, as are the next four. */
  ended: 'INTEGER',
  /** 1 or 0. */
  won: 'INTEGER',
  days: 'INTEGER',
  kills: 'INTEGER',
  taken: 'INTEGER',
};

/** Columns added since the first version. A table from before gets them by itself, the first time a report needs one. */
const MORE = {
  /** They conceded: 1 or 0. */
  gave: 'INTEGER',
  /** How long the war had run, in the game's own time. */
  seconds: 'INTEGER',
  /** Real seconds spent on it. */
  played: 'INTEGER',
  /** Seconds in lulls of 15 or more. */
  quiet: 'INTEGER',
  /** Rival sides still standing. */
  foes: 'INTEGER',
  /** "shape,climate". */
  map: 'TEXT',
  /** Morning cards in pairs of letters, taken then left (b, c, w, s). */
  picks: 'TEXT',
  /**
   * At every dawn, everyone's troops.bases.barracks.castles in base 36, this person first. Players are split by "," and dawns by ";".
   */
  story: 'TEXT',
  /** phone, tablet or desktop, as the browser sees itself (src/stats.ts). */
  device: 'TEXT',
  /** Who each rival was, in the order of the story: a temper, a campaign character or "person". */
  tempers: 'TEXT',
  /** Which of them took this person's base. */
  beat: 'TEXT',
  /** When a war of three or more came down to this person and one rival: "seconds.own troops.troops of that rival". */
  two: 'TEXT',
  /** How they last left it before its end, if they did: hidden (looked away from the page), menu, or new (started another war in its place). */
  quit: 'TEXT',
  /** Orders they gave. */
  acts: 'INTEGER',
  /** When they left or it ended: "own troops.troops of the strongest rival". */
  stand: 'TEXT',
};

/** One person in one war, as it is stored. */
export type Row = Record<keyof typeof FIRST_COLUMNS | keyof typeof MORE, Value>;

const ALL_COLUMNS = { ...FIRST_COLUMNS, ...MORE };
// `as`: Object.keys does not say which keys, but there are no others.
const NAMES = Object.keys(ALL_COLUMNS) as (keyof Row)[];

/** Makes the table. */
export const CREATE_TABLE = `CREATE TABLE IF NOT EXISTS wars (
  ${Object.entries(ALL_COLUMNS)
    .map(([name, type]) => `${name} ${type}`)
    .join(', ')},
  PRIMARY KEY (war, player)) WITHOUT ROWID`;

/** Each adds one of the newer columns to an older table. */
export const ADD_COLUMNS = Object.entries(MORE).map(
  ([name, type]) => `ALTER TABLE wars ADD COLUMN ${name} ${type}`,
);

/** What a later report about the same war changes. Of the newer columns it may lack some, and then what is there stays. */
const CHANGES = [
  ...['ended', 'won', 'days', 'kills', 'taken'].map((name) => `${name} = excluded.${name}`),
  ...Object.keys(MORE).map((name) => `${name} = coalesce(excluded.${name}, wars.${name})`),
];

/**
 * Stores a row, whose values are to be in the order of `valuesOf`.
 * The end repeats everything, so it still counts if the start got lost. Only the first end is kept.
 * Someone who leaves reports how far they got ("so"), which stands until they get further, start another war in its place or the war ends. An
 * unfinished row therefore says where they left.
 */
export const WRITE_ROW = `INSERT INTO wars (${NAMES.join(', ')}) VALUES (${NAMES.map((_, i) => `?${i + 1}`).join(', ')})
  ON CONFLICT (war, player) DO UPDATE SET ${CHANGES.join(', ')}
  WHERE wars.ended IS NULL AND (excluded.ended IS NOT NULL OR ifnull(wars.quit, '') <> 'new' AND excluded.seconds >= ifnull(wars.seconds, -1))`;

/** The values of a row in the order in which `WRITE_ROW` takes them. */
export const valuesOf = (row: Row): Value[] => NAMES.map((name) => row[name]);
