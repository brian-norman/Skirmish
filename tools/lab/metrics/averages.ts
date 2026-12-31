// Sums over lists of numbers.

/** All of them together. */
export const sum = (values: number[]) => values.reduce((total, value) => total + value, 0);

/** The average, or NaN of nothing. */
export const mean = (values: number[]) => (values.length ? sum(values) / values.length : NaN);

/** What lies this share of the way through the values in their order: 0.5 is the middle one. NaN of nothing. */
export function quantile(values: number[], share: number) {
  if (!values.length) return NaN;
  const sorted = [...values].sort((a, b) => a - b);
  const position = (sorted.length - 1) * share;
  const below = Math.floor(position);
  const above = Math.min(sorted.length - 1, below + 1);
  return sorted[below] + (sorted[above] - sorted[below]) * (position - below);
}

/** The one in the middle. */
export const median = (values: number[]) => quantile(values, 0.5);
