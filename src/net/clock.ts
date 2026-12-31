// The clock and the timers of online play, for net.ts and relay-client.ts. Everything that has to do with time goes through here, by the
// browser's own functions as they are at that moment, so a test can put made-up ones in their place.

/** What `setTimeout` gives, to call it off again. */
export type Timer = ReturnType<typeof setTimeout>;

const MS_PER_SECOND = 1000;

/** Milliseconds since the page was opened. */
export const milliseconds = (): number => performance.now();

/** Seconds since the page was opened. */
export const seconds = (): number => performance.now() / MS_PER_SECOND;

/** The time of day in milliseconds, which goes on when the page is opened again. */
export const dateInMs = (): number => Date.now();

/** Does something once, after so many ms. */
export const after = (ms: number, job: () => void): Timer => setTimeout(job, ms);

/** Does something again and again, every so many ms. */
export const every = (ms: number, job: () => void): Timer => setInterval(job, ms);

/** Stops what `after` or `every` began. Nothing happens if there is none, or if it is over. */
export const cancel = (timer: Timer | null): void => clearTimeout(timer ?? undefined);

/** Resolves after so many ms. */
export const sleep = (ms: number): Promise<void> =>
  new Promise((resolve) => {
    after(ms, resolve);
  });
