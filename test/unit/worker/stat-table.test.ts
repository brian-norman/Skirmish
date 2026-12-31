// The SQL of the statistics (worker/stat-table.ts), in the SQLite that comes with Node. test/pages/online/stats.test.ts uses the real database.
import { DatabaseSync } from 'node:sqlite';
import { expect, test } from 'vitest';
import type { Row } from '../../../worker/stat-table.ts';
import { ADD_COLUMNS, CREATE_TABLE, valuesOf, WRITE_ROW } from '../../../worker/stat-table.ts';

const started: Row = {
  war: 'aaaaaaaa',
  player: 'pppppppp',
  mode: 'solo',
  people: 1,
  rivals: 3,
  level: 'normal',
  mission: null,
  started: 1000,
  ended: null,
  won: null,
  days: null,
  kills: null,
  taken: null,
  gave: null,
  seconds: null,
  played: null,
  quiet: null,
  foes: null,
  map: null,
  picks: null,
  story: null,
  device: 'phone',
  tempers: null,
  beat: null,
  two: null,
  quit: null,
  acts: null,
  stand: null,
};
const ended: Row = { ...started, started: 1200, ended: 1200, won: 1, days: 4, kills: 9, taken: 3, gave: 0 };

function newDatabase() {
  const database = new DatabaseSync(':memory:');
  database.exec(CREATE_TABLE);
  return database;
}
const write = (database: DatabaseSync, row: Row) => database.prepare(WRITE_ROW).run(...valuesOf(row));
const readAll = (database: DatabaseSync) => database.prepare('SELECT * FROM wars').all();

/** What the table holds after these reports. */
function rowsAfter(...reports: Row[]) {
  const database = newDatabase();
  for (const row of reports) write(database, row);
  return readAll(database);
}

test('every value lands in its own column', () => {
  const names = Object.keys(started) as (keyof Row)[];
  const row = { ...started };
  for (const [i, name] of names.entries()) row[name] = i;

  // Columns of text give numbers back as text.
  const [stored] = rowsAfter(row);

  for (const [i, name] of names.entries()) expect(Number(stored[name]), name).toBe(i);
});

test('the start and the end of a war share a row, which keeps when it started', () => {
  expect(rowsAfter(started, ended)).toEqual([{ ...ended, started: 1000 }]);
});

test('an end counts without a start', () => {
  expect(rowsAfter(ended)).toEqual([ended]);
});

test('only the first end is kept', () => {
  expect(rowsAfter(ended, { ...ended, ended: 1300, won: 0 })).toEqual([ended]);
});

test('how far somebody got only ever grows', () => {
  const early = { ...started, seconds: 45 };
  const late = { ...started, seconds: 90 };

  expect(rowsAfter(started, late, early)).toEqual([late]);
});

test('how somebody left is the last way they did, also when no time has passed', () => {
  const hidden = { ...started, seconds: 60, quit: 'hidden' };

  expect(rowsAfter(started, hidden, { ...hidden, quit: 'menu' })).toMatchObject([{ quit: 'menu' }]);
});

test('a war that was replaced stays as it was then, until its end', () => {
  const replaced = { ...started, seconds: 60, quit: 'new' };
  const later = { ...started, seconds: 70, quit: 'hidden' };

  expect(rowsAfter(started, replaced, later)).toEqual([replaced]);
  expect(rowsAfter(started, replaced, ended)).toMatchObject([{ won: 1, seconds: 60 }]);
});

test('an end that does not say how it went leaves that as it was', () => {
  const underway = { ...started, seconds: 90, map: 'bay,lakes' };

  expect(rowsAfter(underway, ended)).toEqual([{ ...ended, started: 1000, seconds: 90, map: 'bay,lakes' }]);
});

test('each person in a war has a row', () => {
  expect(rowsAfter(started, { ...started, player: 'qqqqqqqq' })).toHaveLength(2);
});

test('a table from the first version can be given the newer columns', () => {
  const database = newDatabase();
  const added = ADD_COLUMNS.map((sql) => sql.split(' ')[5]);
  for (const name of added) database.exec(`ALTER TABLE wars DROP COLUMN ${name}`);
  expect(() => write(database, ended)).toThrow(/no column named/);

  for (const sql of ADD_COLUMNS) database.exec(sql);
  write(database, ended);

  expect(readAll(database)).toEqual([ended]);
});
