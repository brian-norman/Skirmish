// Which key belongs to which day, and how fast a note swings.

export const KEY_OF_DAY = [0, 5, -2, 3, -4, 1, -5]; // one per weekday
export const frequencyOf = (m: number) => 440 * 2 ** ((m - 69) / 12);
