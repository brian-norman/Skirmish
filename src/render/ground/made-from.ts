// Whether something that was worked out or painted, and kept, still holds.

/** Was it made from exactly these things? If not, it is stale. */
export const isMadeFrom = (made: { of: unknown[] }, sources: unknown[]) =>
  sources.every((source, i) => source === made.of[i]);
