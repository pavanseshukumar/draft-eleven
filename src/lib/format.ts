/** Formatting helpers. `null` statistics are shown as an em dash — never as zero. */
export const dash = "—";

export function num(value: number | null | undefined, digits = 0): string {
  if (value === null || value === undefined || Number.isNaN(value)) return dash;
  return value.toLocaleString("en-IN", { minimumFractionDigits: digits, maximumFractionDigits: digits });
}

export function highScore(hs: number | null, notOut: boolean | null): string {
  if (hs === null) return dash;
  return `${hs}${notOut ? "*" : ""}`;
}

export const oversFromBalls = (balls: number) => `${Math.floor(balls / 6)}${balls % 6 ? `.${balls % 6}` : ""}`;

export const strikeRate = (runs: number, balls: number) => (balls ? (runs * 100) / balls : null);

export const economy = (runs: number, balls: number) => (balls ? (runs * 6) / balls : null);

export function pluralize(n: number, one: string, many = `${one}s`) {
  return `${n} ${n === 1 ? one : many}`;
}
