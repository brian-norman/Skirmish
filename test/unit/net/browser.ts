// What a page has and Node lacks, for the files of src/net/ and relay-client.ts, which look for it as they are loaded. Import this first.
type Listener = () => void;

/** Those who want to know that the page is shown again, or has a network again. */
const listeners: Record<string, Listener[]> = {};
const listen = (event: string, listener: Listener) => {
  (listeners[event] ??= []).push(listener);
};
export const page = { hidden: false, addEventListener: listen };

Object.assign(globalThis, {
  document: page,
  addEventListener: listen,
  location: { protocol: 'https:', origin: 'https://game.example' },
});

/** Something happens to the page. */
export function happen(event: 'online' | 'visibilitychange'): void {
  for (const listener of listeners[event] ?? []) listener();
}
