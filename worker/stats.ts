// Anonymous numbers about wars, kept in a D1 database: one row for each person in each war, written when it
// starts and filled in when it ends. No names, addresses or room codes. queries.sql reads them back.
// Without a STATS binding (previews, a copy with no database) reports are dropped. npm run dev uses a local database.
// What a report may say is in stat-report.ts, and what the table is like in stat-table.ts.
import { isFromOwnPage, reportLimitKey } from './requests.ts';
import { readReport, saysTooLong } from './stat-report.ts';
import type { Row } from './stat-table.ts';
import { ADD_COLUMNS, CREATE_TABLE, valuesOf, WRITE_ROW } from './stat-table.ts';
import type { Env } from './types.ts';

const messageOf = (error: unknown): string => (error instanceof Error ? error.message : String(error));

/** Answers a POST to /stat, which `url` is. 204: stored, or there is nowhere to store it. */
export async function answerReport(request: Request, env: Env, url: URL): Promise<Response> {
  const answer = (status: number) => new Response(null, { status });
  if (request.method !== 'POST') return answer(405);
  if (!isFromOwnPage(request.headers, url)) return answer(403);
  if (!env.STATS) return answer(204);
  if (saysTooLong(request.headers.get('content-length'))) return answer(413);
  const limit = await env.JOINS.limit({ key: reportLimitKey(request.headers) });
  if (!limit.success) return answer(429);

  const row = await receiveRow(request);
  if (!row) return answer(400);
  try {
    await store(env.STATS, row);
  } catch (error) {
    console.error('stats:', messageOf(error));
    return answer(503);
  }
  return answer(204);
}

/** Reads what was sent. Null if it makes no sense, or did not arrive whole. */
async function receiveRow(request: Request): Promise<Row | null> {
  try {
    const text = await request.text();
    return readReport(text, Math.floor(Date.now() / 1000));
  } catch {
    return null;
  }
}

/** Writes a row. If the table is not as it should be, that is mended first. */
async function store(database: D1Database, row: Row): Promise<void> {
  const write = () =>
    database
      .prepare(WRITE_ROW)
      .bind(...valuesOf(row))
      .run();
  try {
    await write();
  } catch (error) {
    await mendTable(database, error);
    await write();
  }
}

/** Mends what made a write fail: a new database gets its table, and an older table the columns it lacks. Throws any other error again. */
async function mendTable(database: D1Database, error: unknown): Promise<void> {
  const message = messageOf(error);
  if (/no such table/.test(message)) {
    await database.prepare(CREATE_TABLE).run();
    return;
  }
  if (!/no such column|no column named/.test(message)) throw error;
  for (const addColumn of ADD_COLUMNS) await runUnlessAdded(database, addColumn);
}

/** Adds a column, which the table may have already: another report may be adding it too. */
async function runUnlessAdded(database: D1Database, addColumn: string): Promise<void> {
  try {
    await database.prepare(addColumn).run();
  } catch (error) {
    if (!/duplicate column/.test(messageOf(error))) throw error;
  }
}
