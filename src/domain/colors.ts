/** The colours a player can take, by number. `data-side` in globals.css says what each one looks like. */
export const COLORS = ["Blue", "Orange", "Green", "Purple", "Yellow", "Pink", "Red", "Teal", "Lime", "Indigo", "Brown", "Grey"] as const;

export const isColor = (x: unknown): x is number => Number.isInteger(x) && (x as number) >= 0 && (x as number) < COLORS.length;

/** The first colour nobody has. There are always more colours than players. */
export const freeColor = (taken: number[]) => COLORS.findIndex((_, i) => !taken.includes(i));

/** Gives side `i` the colour `color`. Whoever had it takes the old one, so no two sides look the same. */
export const swapColor = (colors: number[], i: number, color: number) => colors.map((c, j) => (j === i ? color : c === color ? colors[i] : c));
