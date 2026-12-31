// What only the server has: what wrangler.jsonc binds to it, and what a room remembers with a connection. Types only. What is said between it and
// the pages is in src/protocol.ts.
import type { Opaque, PersonId } from '../src/protocol.ts';
import type { Room } from './room.ts';

/** The bindings of wrangler.jsonc. Written by hand: a new one there needs its line here. */
export interface Env {
  /** The rooms, one object for each code. */
  ROOMS: DurableObjectNamespace<Room>;
  /** How often one address may call. */
  JOINS: RateLimit;
  /** The database for statistics. Previews have none, nor does a copy of the game whose owner left it out. */
  STATS?: D1Database;
}

/**
 * What a room keeps with a connection (`serializeAttachment`). It is still there when Cloudflare has put the room to sleep and forgotten all else,
 * also across a new version of the Worker, so the names of its fields are fixed.
 */
export interface Attachment {
  /** When the connection was made, in ms. */
  born: number;
  /** Who it is. Missing until they said hello, null once they are gone or have called again. */
  id?: PersonId | null;
  /** From their `Hello`: which page this is, and which of its calls. */
  tab?: string;
  n?: number;
  /** Their latest presence. */
  p?: Opaque;
  /** When they last sent it, in ms. */
  seen?: number;
}
/** The attachment of somebody who said hello. */
export type Present = Attachment & { id: PersonId; tab: string; n: number; p: Opaque; seen: number };
