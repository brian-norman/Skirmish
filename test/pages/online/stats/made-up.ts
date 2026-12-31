// Made-up reports, good and bad: what the Worker takes, what it refuses, and how one row comes of several reports.
import type { StatEnd, StatProgress, StatReport } from '../../../../src/protocol.ts';
import { expect, test } from '../../../support/game-page.ts';
import { reportsTo, type SendReport, type Servers } from './servers.ts';

const START: StatReport = {
  war: 'aaaaaaaa',
  player: 'pppppppp',
  mode: 'solo',
  people: 1,
  rivals: 3,
  level: 'normal',
  mission: null,
};
const END: StatEnd = { won: true, days: 4, kills: 9, taken: 3 };
const PROGRESS: StatProgress = {
  seconds: 50,
  played: 60,
  quiet: 0,
  foes: 3,
  map: 'bay,lakes',
  picks: 'bc',
  story: 'u.1.2.0,c.1.0.0,c.1.0.0,c.1.0.0',
  tempers: 'raider,warlord,looter',
  beat: null,
  two: '40.30.61',
};

const NONSENSE = [
  'not json',
  'null',
  '[]',
  { ...START, war: 'x' },
  { ...START, player: "a' OR 1=1" },
  { ...START, mode: 'odd' },
  { ...START, rivals: 99 },
  { ...START, people: 5 },
  { ...START, level: 'toString' },
  { ...START, mission: '<b>' },
  { ...START, device: 'fridge' },
  { ...START, quit: 'bored', so: PROGRESS },
  { ...START, so: { ...PROGRESS, acts: -1 } },
  { ...START, so: { ...PROGRESS, stand: '5' } },
  { ...START, end: 5 },
  { ...START, end: { ...END, days: 1.5 } },
  { ...START, so: { ...PROGRESS, story: '<b>' } },
  { ...START, so: { ...PROGRESS, picks: 'xx' } },
  { ...START, so: { ...PROGRESS, seconds: -1 } },
  { ...START, so: { ...PROGRESS, tempers: 'a,<b>' } },
  { ...START, so: { ...PROGRESS, beat: 'x y' } },
  { ...START, so: { ...PROGRESS, two: '1.2' } },
];

// The columns that a table of the first version does not have.
const NEWER_COLUMNS = [
  'gave',
  'seconds',
  'played',
  'quiet',
  'foes',
  'map',
  'picks',
  'story',
  'device',
  'tempers',
  'beat',
  'two',
  'quit',
  'acts',
  'stand',
];

const ACCEPTED = 204;
const EVERYTHING = 'SELECT * FROM wars';

async function sendStartAndEnd(servers: Servers, send: SendReport) {
  expect.soft(await send(START), 'a new database makes its own table').toBe(ACCEPTED);
  await send({ ...START, end: END });
  await send({ ...START, end: { ...END, won: false } });
  await send(START);
  const rows = await servers.ask(EVERYTHING);
  expect
    .soft(rows, 'start and end share a row, and the first end stands')
    .toMatchObject([{ won: 1, days: 4 }]);
  expect
    .soft(Number(rows[0]?.ended), 'and it ends no sooner than it starts')
    .toBeGreaterThanOrEqual(Number(rows[0]?.started));
  await send({ ...START, war: 'bbbbbbbb', end: { ...END, won: false } });
  expect
    .soft(
      await servers.ask("SELECT won FROM wars WHERE war = 'bbbbbbbb'"),
      'an end without a start still counts',
    )
    .toEqual([{ won: 0 }]);
}

async function sendNonsense(servers: Servers, send: SendReport, site: string) {
  const taken: unknown[] = [];
  for (const report of NONSENSE) if ((await send(report)) !== 400) taken.push(report);
  expect.soft(taken, 'nonsense is refused').toEqual([]);
  expect.soft(await send('x'.repeat(5000)), 'so is anything long').toBe(413);
  expect.soft(await send(START, 'https://example.com'), 'and other sites').toBe(403);
  expect.soft((await fetch(`${site}/stat`)).status, 'and reading').toBe(405);
  expect.soft(await servers.ask(EVERYTHING), 'none of it was stored').toHaveLength(2);
}

// A database from before the newer columns gets them by itself.
async function sendToAnOlderTable(servers: Servers, send: SendReport) {
  for (const column of NEWER_COLUMNS) await servers.ask(`ALTER TABLE wars DROP COLUMN ${column}`);
  const start = { ...START, war: 'eeeeeeee' };
  const stored = async () => (await servers.ask("SELECT * FROM wars WHERE war = 'eeeeeeee'"))[0];

  const status = await send({ ...start, so: PROGRESS, device: 'phone' });
  const { story, tempers, two } = PROGRESS;
  expect
    .soft(
      { status, row: await stored(), rows: (await servers.ask(EVERYTHING)).length },
      'an older table grows the newer columns',
    )
    .toMatchObject({
      status: ACCEPTED,
      row: { story, device: 'phone', tempers, two, ended: null },
      rows: 3,
    });
  await send({ ...start, so: { ...PROGRESS, seconds: 20 } });
  expect.soft((await stored())?.seconds, 'a late report does not turn the clock back').toBe(50);

  await send({ ...start, end: { ...END, gave: true }, so: { ...PROGRESS, seconds: 190, foes: 1 } });
  await send({ ...start, so: { ...PROGRESS, seconds: 900 } });
  expect
    .soft(await stored(), 'the end settles how it went')
    .toMatchObject({ seconds: 190, foes: 1, gave: 1, won: 1, device: 'phone' });
}

async function sendWaysOfLeaving(servers: Servers, send: SendReport) {
  const leave = async (quit: StatReport['quit'], seconds: number) => {
    await send({ ...START, war: 'cccccccc', quit, so: { ...PROGRESS, seconds, acts: 7, stand: '12.40' } });
    return servers.ask("SELECT quit, acts, stand, seconds FROM wars WHERE war = 'cccccccc'");
  };
  const replaced = [{ quit: 'new', acts: 7, stand: '12.40', seconds: 60 }];
  await leave('menu', 60);
  expect.soft(await leave('new', 60), 'a war replaced where it was left says so').toEqual(replaced);
  expect.soft(await leave('hidden', 70), 'and that stands').toEqual(replaced);
}

async function sendOtherKinds(servers: Servers, send: SendReport) {
  const firstWar = { ...START, war: 'ffffffff', mode: 'first', rivals: 1, level: 'easy', end: END };
  const teamWar = { ...START, war: 'dddddddd', mode: 'teams', people: 2, end: END };
  for (const [war, message] of [
    [firstWar, 'the first war is a kind of its own'],
    [teamWar, 'a war in teams is a kind of its own'],
  ] as const) {
    const status = await send(war);
    const [row] = await servers.ask(`SELECT won FROM wars WHERE mode = '${war.mode}'`);
    expect.soft({ status, won: row?.won }, message).toEqual({ status: ACCEPTED, won: 1 });
  }
}

export async function sendMadeUpReports(servers: Servers, site: string) {
  const send = reportsTo(site);
  await test.step('start and end', () => sendStartAndEnd(servers, send));
  await test.step('nonsense', () => sendNonsense(servers, send, site));
  await test.step('an older table', () => sendToAnOlderTable(servers, send));
  await test.step('ways of leaving', () => sendWaysOfLeaving(servers, send));
  await test.step('other kinds of war', () => sendOtherKinds(servers, send));
}
