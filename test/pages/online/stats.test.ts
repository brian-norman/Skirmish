// Runs the real Worker with a throwaway D1 database: sends it good and bad reports, plays real wars in a browser,
// then asks every question in worker/queries.sql.
import cp from 'node:child_process';
import fs from 'node:fs';
import path from 'node:path';
import { expect, test } from '../../support/game-page.ts';
import { sendMadeUpReports } from './stats/made-up.ts';
import { playRealWars } from './stats/real-wars.ts';
import { DATABASE, reportsTo, root, Servers } from './stats/servers.ts';

let servers: Servers;
test.beforeAll(() => {
  servers = new Servers();
});
test.afterAll(() => servers.stop());

const readQuestions = () =>
  fs
    .readFileSync(path.join(root, 'worker/queries.sql'), 'utf8')
    .replace(/^--.*$/gm, '')
    .split(';')
    .map((question) => question.trim())
    .filter(Boolean);

// The answers to the last question are what the lab judges real wars by.
function expectLabReads(answers: unknown[]) {
  const { dir } = servers;
  fs.writeFileSync(path.join(dir, 'real.json'), JSON.stringify([{ results: answers }]));
  const lab = cp.spawnSync(
    process.execPath,
    [path.join(root, 'tools/lab/lab.ts'), '--real', path.join(dir, 'real.json')],
    { encoding: 'utf8' },
  );
  expect
    .soft({ status: lab.status, says: lab.stdout }, `the lab reads real wars: ${lab.stderr}`)
    .toEqual({ status: 0, says: expect.stringMatching(/real solo wars: \d+ won/) });
}

async function askEveryQuestion() {
  const questions = readQuestions();
  // Some questions compare days, so a few wars are moved to the day before.
  await servers.ask("UPDATE wars SET started = started - 90000 WHERE mode = 'campaign'");
  await servers.ask(
    "INSERT INTO wars (war, player, mode, people, rivals, level, started, seconds) VALUES ('ffffffff', 'qqqqqqqq', 'solo', 1, 3, 'normal', unixepoch() - 90000, 100)",
  );
  expectLabReads(await servers.ask(questions.at(-1)!));
  for (const question of questions) {
    const answer = await servers.ask(question).catch((error: unknown) => String(error));
    const rows = typeof answer === 'string' ? [] : answer;
    const said = typeof answer === 'string' ? answer : JSON.stringify(rows[0]);
    expect.soft(rows.length, `query answers: ${said}`).toBeGreaterThan(0);
  }
}

test('stats', async ({ browser }) => {
  const { dir } = servers;
  const starting = servers.start('off.json');
  // Its failure is only looked at further down, and must not end the process before.
  starting.catch(() => {});
  // Those with a database share its folder, so one after another: two that open it at once can find it locked.
  const site = await servers.start('on.json', DATABASE, dir);
  // The made-up reports go to a Worker that counts apart, because each takes no more than 40 a minute from one address.
  const apart = await servers.start(
    'own.json',
    {
      ...DATABASE,
      ratelimits: [{ name: 'JOINS', namespace_id: '1', simple: { limit: 40, period: 60 } }],
    },
    dir,
  );
  await servers.openDatabase();
  const withoutDatabase = await starting;

  await test.step('reports, good and bad', () => sendMadeUpReports(servers, apart));
  await test.step('real wars', () => playRealWars(browser, servers, site));
  await test.step('every question', () => askEveryQuestion());
  expect
    .soft(
      await reportsTo(withoutDatabase)({ war: 'cccccccc' }),
      'without a database reports are dropped quietly',
    )
    .toBe(204);
  const send = reportsTo(site);
  const statuses = await Promise.all(Array.from({ length: 90 }, () => send('null')));
  expect.soft(statuses, 'one address cannot send without end').toContain(429);
});
