// Numbers and days in words, for the panel at the top.

/** A number of things: "1 day", "3 days". */
export const plural = (count: number, one: string) => `${count} ${one}${count === 1 ? '' : 's'}`;
/** How long this many days are, in words. A day that has begun counts whole. */
export const daysLeft = (days: number) => (days < 1 ? 'less than a day' : plural(Math.ceil(days), 'day'));
