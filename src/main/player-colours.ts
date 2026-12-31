// Which colours the players of a war wear.

/** The colours of this many players, as places in a list of `available` ones: first those that are taken, then the others in order. */
export function coloursFor(taken: number[], players: number, available: number): number[] {
  const free = Array.from({ length: available }, (_, colour) => colour).filter(
    (colour) => !taken.includes(colour),
  );
  return [...taken, ...free].slice(0, players);
}
