// Anonymous numbers about wars, kept in a D1 database: one row for each person in each war, written when it
// starts and filled in when it ends. No names, addresses or room codes. queries.sql reads them back.
// Without a STATS binding (previews, a copy with no database) reports are dropped. npm run dev uses a local database.
const TABLE = `CREATE TABLE IF NOT EXISTS wars (
  war TEXT NOT NULL, player TEXT NOT NULL, mode TEXT NOT NULL, people INTEGER NOT NULL, rivals INTEGER NOT NULL, level TEXT, mission TEXT,
  started INTEGER NOT NULL, ended INTEGER, won INTEGER, days INTEGER, kills INTEGER, taken INTEGER,
  PRIMARY KEY (war, player)) WITHOUT ROWID`;
// The end repeats everything, so it still counts if the start got lost. Only the first end is kept.
const WRITE = `INSERT INTO wars (war, player, mode, people, rivals, level, mission, started, ended, won, days, kills, taken) VALUES (?1, ?2, ?3, ?4, ?5, ?6, ?7, ?8, ?9, ?10, ?11, ?12, ?13)
  ON CONFLICT (war, player) DO UPDATE SET ended = excluded.ended, won = excluded.won, days = excluded.days, kills = excluded.kills, taken = excluded.taken
  WHERE wars.ended IS NULL AND excluded.ended IS NOT NULL`;
const MODES = ['solo', 'campaign', 'online', 'teams'], LEVELS = ['easy', 'normal', 'hard'], BYTES = 600;
const id = v => typeof v === 'string' && /^[a-z0-9]{8,32}$/.test(v), int = (v, lo, hi) => Number.isInteger(v) && v >= lo && v <= hi;

function row(m, t) { // what a browser sent, as values to store, or null if it makes no sense
  if (!m || typeof m !== 'object' || !id(m.war) || !id(m.player) || !MODES.includes(m.mode) || !int(m.people, 1, 8) || !int(m.rivals, 1, 7) || m.people > m.rivals + 1) return null;
  if (m.level != null && !LEVELS.includes(m.level) || m.mission != null && !(typeof m.mission === 'string' && /^[a-z]{1,20}$/.test(m.mission))) return null;
  const what = [m.war, m.player, m.mode, m.people, m.rivals, m.level ?? null, m.mission ?? null, t];
  if (m.end == null) return [...what, null, null, null, null, null];
  const e = m.end; if (typeof e.won !== 'boolean' || !int(e.days, 1, 9999) || !int(e.kills, 0, 1e6) || !int(e.taken, 0, 1e6)) return null;
  return [...what, t, +e.won, e.days, e.kills, e.taken];
}

export async function stat(req, env, url) {
  const say = status => new Response(null, { status });
  if (req.method !== 'POST') return say(405);
  if (req.headers.get('origin') !== url.origin) return say(403); // only this copy of the game
  if (!env.STATS) return say(204);
  if (!(+req.headers.get('content-length') <= BYTES)) return say(413);
  const ok = await env.JOINS.limit({ key: 'stat ' + (req.headers.get('cf-connecting-ip') || 'local') }); if (!ok.success) return say(429);
  let values = null; try { const text = await req.text(); if (text.length <= BYTES) values = row(JSON.parse(text), Math.floor(Date.now() / 1000)); } catch {}
  if (!values) return say(400);
  const write = () => env.STATS.prepare(WRITE).bind(...values).run();
  try { await write().catch(async e => { if (!/no such table/.test(e.message)) throw e; await env.STATS.prepare(TABLE).run(); await write(); }); } // a new database makes its own table
  catch (e) { console.error('stats:', e.message); return say(503); }
  return say(204);
}
