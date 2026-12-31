// Sends a report about a war to the server, with a random number that stands for this browser. A report that fails is forgotten.
import type { StatReport } from '../protocol.ts';

/**
 * Everything that is ever sent about a war, but for two things that `send` adds: the random number of this browser and the kind of device.
 * Players are promised that there is nothing else ("What is kept" in .claude/rules/stats.md): never a name or the code of a room.
 */
export type Report = Omit<StatReport, 'player' | 'device'>;

/** Where the browser keeps its number. */
const KEY = 'skirmish.player';
const VALID_NUMBER = /^[a-z0-9]{8,32}$/;
const RANDOM_BYTES = 16;
/** The short side of the smallest tablet, in CSS pixels. */
const TABLET_WIDTH = 600;

/** A random number, in hexadecimal digits. */
export function randomNumber(): string {
  const bytes = crypto.getRandomValues(new Uint8Array(RANDOM_BYTES));
  return Array.from(bytes, (byte) => byte.toString(16).padStart(2, '0')).join('');
}

/** The number this browser was given before, or null if there is none, or it cannot be read. */
function savedNumber(): string | null {
  try {
    const saved = localStorage.getItem(KEY);
    return saved && VALID_NUMBER.test(saved) ? saved : null;
  } catch {
    return null;
  }
}
/** A new number for this browser. Where nothing can be saved it lasts as long as the page. */
function newNumber(): string {
  const made = randomNumber();
  try {
    localStorage.setItem(KEY, made);
  } catch {}
  return made;
}
let browserNumber: string | null = null;
/** The random number that stands for this browser. */
const player = () => (browserNumber ??= savedNumber() ?? newNumber());

/**
 * Told by the main way of pointing, so a laptop with a touch screen is a desktop. The short side of the screen tells a phone from a tablet,
 * whichever way it is held.
 */
function device(): NonNullable<StatReport['device']> {
  if (!matchMedia('(pointer: coarse)').matches) return 'desktop';
  return Math.min(screen.width, screen.height) < TABLET_WIDTH ? 'phone' : 'tablet';
}

/** Not from a file on disk, nor from a browser driven by a script, such as the tests. */
const counts = () => /^https?:$/.test(location.protocol) && !navigator.webdriver;

/** Sends a report and does not wait for it, so that it also gets away while the page is being closed. */
export function send(report: Report): void {
  if (!counts()) return;
  try {
    fetch('/stat', {
      method: 'POST',
      body: JSON.stringify({ ...report, player: player(), device: device() } satisfies StatReport),
      keepalive: true,
    }).catch(() => {});
  } catch {}
}
