// Numbers and days in words, for the panel at the top.

export const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;
export const daysLeft = (d: number) => (d < 1 ? 'less than a day' : plural(Math.ceil(d), 'day'));
