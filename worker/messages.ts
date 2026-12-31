// Reading what a page sends to its room: how long it may be, and what kind of message it is. src/protocol.ts says what each kind means.
import type { Hello, LetterTo, Opaque, PageMessage, PersonId, Unchecked } from '../src/protocol.ts';
import { isPlainObject } from './checks.ts';

/** How long a presence may be, in bytes. */
const LONGEST_PRESENCE = 4096;
/** How many letters a hello or a letter needs around its content. */
const WRAPPING = 200;
/** How many letters a message may have. */
const LONGEST_MESSAGE = LONGEST_PRESENCE + WRAPPING;
/** The largest war that may be opened again, in letters. */
const LONGEST_WAR = 262144;

/** What a secret looks like (`Hello.hello`). */
const SECRET = /^[a-z0-9]{20,40}$/;
/** How many bytes of the fingerprint of a secret make a person's id. */
const ID_BYTES = 8;

/** A message of which nothing has been looked at but that it is an object. */
export type Message = Unchecked<PageMessage>;

/** Is a message longer than any page would send? Only one that opens a war may be long, and that has to show at once. */
export function isTooLong(text: string): boolean {
  const longest = text.startsWith('{"open"') ? LONGEST_WAR : LONGEST_MESSAGE;
  return text.length > longest;
}

/** Reads the text of a message. Null if it is not JSON, or no object. */
export function parseMessage(text: string): Message | null {
  try {
    const parsed: unknown = JSON.parse(text);
    return typeof parsed === 'object' ? parsed : null;
  } catch {
    return null;
  }
}

/** Somebody says who they are. Whether their secret is one is for `isSecret` to say. */
export const isHello = (message: Message): message is Message & Pick<Hello, 'hello'> =>
  typeof message.hello === 'string';

/** A letter for one person in the room. */
export const isLetter = (message: Message): message is Message & LetterTo =>
  typeof message.to === 'string' && typeof message.m === 'string';

/** Something for the clock of the war. */
export const isWarOrder = (message: Message): boolean =>
  Boolean(message.open || message.sync || message.c) || message.a !== undefined;

/** Is this a presence: an object, and not too long? What is in it is for the pages to check. */
export const isPresence = (value: unknown): value is Opaque =>
  isPlainObject(value) && new TextEncoder().encode(JSON.stringify(value)).length <= LONGEST_PRESENCE;

/** Could this be the secret of a person? */
export const isSecret = (text: string): boolean => SECRET.test(text);

/** Your id is a fingerprint of a secret only you hold, so nobody can pose as you. */
export async function personIdOf(secret: string): Promise<PersonId> {
  const hash = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(secret));
  const start = new Uint8Array(hash).slice(0, ID_BYTES);
  return Array.from(start, (byte) => byte.toString(16).padStart(2, '0')).join('');
}
