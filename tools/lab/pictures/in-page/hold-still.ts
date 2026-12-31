// Takes the clocks and the chance out of a page. It runs before the game loads.

/** What is left on the page to set its clock with. */
export interface Held {
  clock: {
    /** What `performance.now` says. */
    now: number;
    /** How much later it is each time it is asked. */
    perLook: number;
  };
  /** Starts the clock and the random numbers from the beginning. */
  again: () => void;
}

/** Playwright sends it to the page as text, so it can use nothing from outside itself. */
export function holdStill() {
  /** Every date is this one, in ms. */
  const TODAY = 1.7e12;
  const clock = { now: 1000, perLook: 0 };
  let seed = 1;
  self.held = {
    clock,
    again() {
      clock.now = 1000;
      seed = 1;
    },
  };
  performance.now = () => (clock.now += clock.perLook);
  self.Date = new Proxy(Date, {
    construct: (RealDate, from: []) => (from.length ? new RealDate(...from) : new RealDate(TODAY)),
    get: (RealDate, name) => (name === 'now' ? () => TODAY : Reflect.get(RealDate, name)),
  });
  Math.random = () => {
    seed = Math.imul(seed, 48271) & 0x7fffffff || 1;
    return seed / 0x80000000;
  };
  // The page itself must never draw: how often it could would be different every time.
  const never = () => 0;
  self.requestAnimationFrame = never;
  Object.assign(self, { setTimeout: never, setInterval: never });
}
