// A copy of the war as letters: zipped, as text, and in parts, because a letter can only be so long. And back again.
import type { PartLetter, WantLetter } from '../protocol.ts';

/** How much of a copy goes into one letter, in letters. */
const PART_LENGTH = 3800;
/** The largest copy that is unzipped, in bytes. */
const LARGEST_COPY = 8e6;
/** How many bytes are turned into text at once. All of them would be more arguments than a call can take. */
const BYTES_AT_ONCE = 8192;

/** Can this browser zip and unzip? */
export const CAN_ZIP = typeof CompressionStream === 'function' && typeof DecompressionStream === 'function';

/** Somebody asks for our copy. */
interface Want {
  request: number;
  canUnzip: boolean;
}
/** One part of a copy. */
interface Part {
  request: number;
  /** Counted from 0. */
  index: number;
  count: number;
  isZipped: boolean;
  data: string;
}

/** A letter that asks for a copy. */
export const wantLetter = (request: number): WantLetter => `want.${request}.${CAN_ZIP ? 1 : 0}`;

/** Reads such a letter. Null if it is anything else. */
export function readWant(text: string): Want | null {
  const found = text.match(/^want\.(\d+)\.([01])$/);
  return found && { request: +found[1], canUnzip: found[2] === '1' };
}

/** Reads a letter with a part of a copy. Null if it is anything else. The numbers can be any, and not even fit together. */
export function readPart(text: string): Part | null {
  const found = text.match(/^(\d+)\.(\d+)\.(\d+)\.([01])\.([\w+/=]+)$/);
  if (!found) return null;
  const [, request, index, count, zip, data] = found;
  return { request: +request, index: +index, count: +count, isZipped: zip === '1', data };
}

/** The letters that carry a packed copy in answer to a request. */
export function partLetters(request: number, isZipped: boolean, packed: string): PartLetter[] {
  const count = Math.ceil(packed.length / PART_LENGTH);
  return Array.from({ length: count }, (_, index): PartLetter => {
    const data = packed.slice(index * PART_LENGTH, (index + 1) * PART_LENGTH);
    return `${request}.${index}.${count}.${isZipped ? 1 : 0}.${data}`;
  });
}

/** Turns anything that JSON can hold into text for letters. */
export async function pack(value: unknown, isZipped: boolean): Promise<string> {
  const plain = new TextEncoder().encode(JSON.stringify(value));
  const bytes = isZipped ? await runThrough(plain, new CompressionStream('gzip')) : plain;
  let characters = '';
  for (let i = 0; i < bytes.length; i += BYTES_AT_ONCE) {
    characters += String.fromCharCode(...bytes.subarray(i, i + BYTES_AT_ONCE));
  }
  return btoa(characters);
}

/** The reverse of `pack`. Nobody has looked at what comes out. Fails if it cannot be read. */
export async function unpack(packed: string, isZipped: boolean): Promise<unknown> {
  const bytes = Uint8Array.from(atob(packed), (character) => character.charCodeAt(0));
  const plain = isZipped ? await runThrough(bytes, new DecompressionStream('gzip')) : bytes;
  return JSON.parse(new TextDecoder().decode(plain));
}

/** Zips or unzips, but never without end: a small zip can hold far more than there is memory for. */
async function runThrough(
  bytes: Uint8Array<ArrayBuffer>,
  stream: CompressionStream | DecompressionStream,
): Promise<Uint8Array<ArrayBuffer>> {
  const reader = new Blob([bytes]).stream().pipeThrough(stream).getReader();
  const chunks = [];
  let length = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    length += value.length;
    if (length > LARGEST_COPY) {
      reader.cancel().catch(() => {});
      throw new Error('too big');
    }
    chunks.push(value);
  }
  const all = new Uint8Array(length);
  let filled = 0;
  for (const chunk of chunks) {
    all.set(chunk, filled);
    filled += chunk.length;
  }
  return all;
}
