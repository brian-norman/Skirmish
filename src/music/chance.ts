// Chance that comes out the same again, and small help with lists.

// Random numbers from 0 to just under 1, the same ones for the same seed
export function seededRandom(seed: number): () => number {
  return () => {
    seed = (seed + 0x6d2b79f5) | 0;
    let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}
export const evenHits = (hits: number, len: number) =>
  Array.from({ length: len }, (_, i) => (i * hits) % len < hits); // evenly spaced hits
export const each = <Item>(list: readonly Item[], f: (item: Item, i: number) => void) => list.forEach(f);
