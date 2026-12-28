export const MAX_NAME_LENGTH = 24;

export function cleanName(raw: string, fallback: string): string {
  const name = raw.replace(/\s+/g, " ").trim().slice(0, MAX_NAME_LENGTH);
  return name || fallback;
}

/** Tidied names in playing order. Blanks become "Player n" and repeats get a number. */
export function cleanNames(raw: string[]): string[] {
  const used = new Set<string>();
  return raw.map((r, i) => {
    const base = cleanName(r, `Player ${i + 1}`);
    let name = base;
    for (let n = 2; used.has(name.toLowerCase()); n++) name = `${base} (${n})`;
    used.add(name.toLowerCase());
    return name;
  });
}
