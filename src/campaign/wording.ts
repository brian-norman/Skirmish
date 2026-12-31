// Numbers and days in words, for the panel at the top.

/** A number of things: "1 day", "3 days". */
export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
/** How long `d` days are, in words. A day that has begun counts whole. */
export const daysLeft = (d: number) => (d < 1 ? 'less than a day' : plural(Math.ceil(d), 'day'));
