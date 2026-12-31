// The parts of a browser that the statistics use (src/stats.ts), pretended, and what was sent through them.
import { vi } from 'vitest';
import type { StatReport } from '../../../src/protocol.ts';

export interface SentReport {
  url: string;
  options: RequestInit;
  report: StatReport;
}
interface PageOptions {
  protocol?: string;
  /** A script drives the browser. */
  webdriver?: boolean;
  /** People point with a finger. */
  touch?: boolean;
  screen?: { width: number; height: number };
  /** The number this browser was given before. */
  savedNumber?: string;
  /** Nothing can be read or saved. */
  noStorage?: boolean;
  offline?: boolean;
}

/** Puts a page there, and answers with the list that whatever it sends is added to. `vi.unstubAllGlobals` takes it away. */
export function pretendPage({
  protocol = 'https:',
  webdriver = false,
  touch = false,
  screen = { width: 1280, height: 800 },
  savedNumber,
  noStorage = false,
  offline = false,
}: PageOptions = {}) {
  const sent: SentReport[] = [];
  const saves = new Map(savedNumber ? [['skirmish.player', savedNumber]] : []);
  const storage = () => {
    if (noStorage) throw new Error('No storage here');
    return saves;
  };
  vi.stubGlobal('location', { protocol });
  vi.stubGlobal('navigator', { webdriver });
  vi.stubGlobal('matchMedia', () => ({ matches: touch }));
  vi.stubGlobal('screen', screen);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => storage().get(key) ?? null,
    setItem: (key: string, value: string) => storage().set(key, value),
  });
  vi.stubGlobal('fetch', (url: string, options: RequestInit) => {
    sent.push({ url, options, report: JSON.parse(String(options.body)) as StatReport });
    return offline ? Promise.reject(new Error('Offline')) : Promise.resolve(new Response());
  });
  return { sent, saves };
}
