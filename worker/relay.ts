// The relay. It introduces the people in a room, passes their latest state to each other, and letters from one to another.
// Once a war begins it also keeps its clock, so that no player's phone has to.
// It knows nothing about the game, stores nothing and logs nothing. (Anonymous numbers about wars go to stats.ts.)
//
// This file is where every request comes in. Each of the others runs only what stands above it:
//   types.ts            what only the server has. What is said between it and the pages is in src/protocol.ts
//   checks.ts           looking at values that can be anything
//   requests.ts         what a request says before anything is done with it
//   rate-limit.ts, messages.ts    how much one connection may send, and reading it
//   claims.ts           who has the most of a war that was forgotten
//   war.ts              the clock of one war
//   room.ts             all that happens in one room
//   stat-table.ts, stat-report.ts, stats.ts    the statistics: their table, checking a report, and storing it
//   queries.sql         questions to ask that table
import { connectionLimitKey, isFromOwnPage, roomCodeIn } from './requests.ts';
import { answerReport } from './stats.ts';
import type { Env } from './types.ts';

// wrangler.jsonc finds the rooms by this name.
export { Room } from './room.ts';

/** Tells a page that this copy of the game has a relay. */
const sayHereIAm = (): Response => Response.json({ relay: 1 }, { headers: { 'cache-control': 'no-store' } });

/** Lets a page into the room with a code, by a WebSocket. */
async function enterRoom(code: string, request: Request, env: Env, url: URL): Promise<Response> {
  if (request.headers.get('upgrade')?.toLowerCase() !== 'websocket') {
    return new Response('Expected a WebSocket', { status: 426 });
  }
  if (!isFromOwnPage(request.headers, url)) return new Response('Wrong site', { status: 403 });
  const limit = await env.JOINS.limit({ key: connectionLimitKey(request.headers) });
  if (!limit.success) return new Response('Too many tries', { status: 429 });
  return env.ROOMS.get(env.ROOMS.idFromName(code)).fetch(request);
}

/** The Worker itself. */
export default {
  /** Cloudflare calls this for the paths in `run_worker_first` of wrangler.jsonc, and for those that are no file of the game. */
  async fetch(request, env) {
    const url = new URL(request.url);
    if (url.pathname === '/relay') return sayHereIAm();
    if (url.pathname === '/stat') return answerReport(request, env, url);
    const code = roomCodeIn(url.pathname);
    if (!code) return new Response('No such room', { status: 404 });
    return enterRoom(code, request, env, url);
  },
} satisfies ExportedHandler<Env>;
