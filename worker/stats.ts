// Anonymous numbers about wars, kept in a D1 database: one row for each person in each war, written when it
// starts and filled in when it ends. No names, addresses or room codes. queries.sql reads them back.
// Without a STATS binding (previews, a copy with no database) reports are dropped. npm run dev uses a local database.
import type { StatProgress, StatReport } from '../src/protocol.ts';
import type { Env } from './types.ts';

/** Something that a column of the table can hold. */
type Value = string | number | null;

// Columns added since the first version. A table from before gets them by itself, the first time a report needs one.
//   gave: conceded. seconds: how long the war had run, in the game's own time. played: real seconds spent on it. quiet: seconds in lulls of 15 or more
//   foes: rival sides still standing. map: shape,climate. picks: morning cards in pairs of letters, taken then left (b, c, w, s)
//   device: phone, tablet or desktop, as the browser sees itself (src/stats.ts)
//   tempers: who each rival was, in the order of the story: a temper, a campaign character or "person". beat: which of them took this person's base
//   two: when a war of three or more came down to this person and one rival, seconds.own troops.troops of that rival
//   story: at every dawn, everyone's troops.bases.barracks.castles in base 36, this person first; players split by "," and dawns by ";"
const MORE = {
  gave: 'INTEGER',
  seconds: 'INTEGER',
  played: 'INTEGER',
  quiet: 'INTEGER',
  foes: 'INTEGER',
  map: 'TEXT',
  picks: 'TEXT',
  story: 'TEXT',
  device: 'TEXT',
  tempers: 'TEXT',
  beat: 'TEXT',
  two: 'TEXT',
};
const TABLE = `CREATE TABLE IF NOT EXISTS wars (
  war TEXT NOT NULL, player TEXT NOT NULL, mode TEXT NOT NULL, people INTEGER NOT NULL, rivals INTEGER NOT NULL, level TEXT, mission TEXT,
  started INTEGER NOT NULL, ended INTEGER, won INTEGER, days INTEGER, kills INTEGER, taken INTEGER, ${Object.entries(
    MORE,
  )
    .map((c) => c.join(' '))
    .join(', ')},
  PRIMARY KEY (war, player)) WITHOUT ROWID`;
// The end repeats everything, so it still counts if the start got lost. Only the first end is kept.
// Someone who looks away reports how far they got ("so"), which stands until they get further or the war ends. An unfinished row therefore says where they left.
const WRITE = `INSERT INTO wars (war, player, mode, people, rivals, level, mission, started, ended, won, days, kills, taken, ${Object.keys(MORE).join(', ')}) VALUES (${Array.from({ length: 13 + Object.keys(MORE).length }, (_, i) => '?' + (i + 1)).join(', ')})
  ON CONFLICT (war, player) DO UPDATE SET ended = excluded.ended, won = excluded.won, days = excluded.days, kills = excluded.kills, taken = excluded.taken, ${Object.keys(
    MORE,
  )
    .map((k) => `${k} = coalesce(excluded.${k}, wars.${k})`)
    .join(', ')}
  WHERE wars.ended IS NULL AND (excluded.ended IS NOT NULL OR excluded.seconds > ifnull(wars.seconds, -1))`;
const MODES = ['first', 'solo', 'campaign', 'online', 'teams'];
const LEVELS = ['easy', 'normal', 'hard'];
const DEVICES = ['phone', 'tablet', 'desktop'];
const BYTES = 4000;
const id = (v: unknown) => typeof v === 'string' && /^[a-z0-9]{8,32}$/.test(v);
// `as number`: what isInteger has just looked at.
const int = (v: unknown, lo: number, hi: number) =>
  Number.isInteger(v) && (v as number) >= lo && (v as number) <= hi;

// Whatever these two get came from the network and can be anything. Their types are what it claims to be, and no field is used before it was looked at.
function sofar(q: StatProgress): Value[] | null {
  // the part about how it went, or null if it makes no sense
  const text = (v: unknown, like: RegExp) => typeof v === 'string' && like.test(v);
  if (
    typeof q !== 'object' ||
    ![q.seconds, q.played, q.quiet].every((v) => int(v, 0, 1e6)) ||
    !int(q.foes, 0, 7) ||
    (q.map != null && !text(q.map, /^[a-z]{1,12},[a-z]{1,12}$/)) ||
    !text(q.picks, /^([bcws]{2}){0,40}$/) ||
    !text(q.story, /^[0-9a-z.,;]{0,3000}$/)
  ) {
    return null;
  }
  if (
    (q.tempers != null && !text(q.tempers, /^[a-z]{1,12}(,[a-z]{1,12}){0,6}$/)) ||
    (q.beat != null && !text(q.beat, /^[a-z]{1,12}$/)) ||
    (q.two != null && !text(q.two, /^\d{1,6}\.\d{1,4}\.\d{1,4}$/))
  ) {
    return null;
  } // a page from before these were sent has none
  return [q.seconds, q.played, q.quiet, q.foes, q.map ?? null, q.picks, q.story];
}
function row(m: StatReport | null, t: number): Value[] | null {
  // what a browser sent, as values to store, or null if it makes no sense
  if (
    !m ||
    typeof m !== 'object' ||
    !id(m.war) ||
    !id(m.player) ||
    !MODES.includes(m.mode) ||
    !int(m.people, 1, 8) ||
    !int(m.rivals, 1, 7) ||
    m.people > m.rivals + 1
  ) {
    return null;
  }
  if (
    (m.level != null && !LEVELS.includes(m.level)) ||
    (m.mission != null && !(typeof m.mission === 'string' && /^[a-z]{1,20}$/.test(m.mission)))
  ) {
    return null;
  }
  if (m.device != null && !DEVICES.includes(m.device)) return null; // a page from before this was sent has none
  const so: Value[] | null = m.so == null ? Array(7).fill(null) : sofar(m.so);
  if (!so) return null;
  const who = [m.device, m.so?.tempers, m.so?.beat, m.so?.two].map((v) => v ?? null);
  const what = [m.war, m.player, m.mode, m.people, m.rivals, m.level ?? null, m.mission ?? null, t];
  if (m.end == null) return [...what, null, null, null, null, null, null, ...so, ...who];
  const e = m.end;
  if (
    typeof e.won !== 'boolean' ||
    !int(e.days, 1, 9999) ||
    !int(e.kills, 0, 1e6) ||
    !int(e.taken, 0, 1e6) ||
    (e.gave != null && typeof e.gave !== 'boolean')
  ) {
    return null;
  }
  return [...what, t, +e.won, e.days, e.kills, e.taken, e.gave == null ? null : +e.gave, ...so, ...who];
}

/** Answers a POST to /stat, which `url` is. 204: stored, or there is nowhere to store it. */
export async function stat(req: Request, env: Env, url: URL): Promise<Response> {
  const say = (status: number) => new Response(null, { status });
  if (req.method !== 'POST') return say(405);
  if (req.headers.get('origin') !== url.origin) return say(403); // only this copy of the game
  if (!env.STATS) return say(204);
  // `!`: without the header it is null, which counts as 0. Then only the length of the text below decides.
  if (!(+req.headers.get('content-length')! <= BYTES)) return say(413);
  const ok = await env.JOINS.limit({ key: 'stat ' + (req.headers.get('cf-connecting-ip') || 'local') });
  if (!ok.success) return say(429);
  let values: Value[] | null = null;
  try {
    const text = await req.text();
    if (text.length <= BYTES) values = row(JSON.parse(text), Math.floor(Date.now() / 1000));
  } catch {}
  if (!values) return say(400);
  const write = () =>
    env
      .STATS!.prepare(WRITE)
      .bind(...values!)
      .run();
  try {
    await write().catch(async (e: Error) => {
      if (/no such table/.test(e.message)) {
        await env.STATS!.prepare(TABLE).run();
      } // a new database makes its own table
      else if (/no such column|no column named/.test(e.message)) {
        for (const [k, kind] of Object.entries(MORE)) {
          await env
            .STATS!.prepare(`ALTER TABLE wars ADD COLUMN ${k} ${kind}`)
            .run()
            .catch((x: Error) => {
              if (!/duplicate column/.test(x.message)) throw x;
            });
        }
      } // and an older one the columns it lacks, which another report may be adding too
      else throw e;
      await write();
    });
  } catch (e) {
    console.error('stats:', (e as Error).message);
    return say(503);
  }
  return say(204);
}
