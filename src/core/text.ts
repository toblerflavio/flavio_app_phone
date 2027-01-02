/** Lower case, without accents. */
export const fold = (s: string) =>
  s
    .toLowerCase()
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .replace(/ß/g, "ss");

/** Whether every word is somewhere in one of the texts. */
export function has(text: string, ...within: (string | null | undefined)[]): boolean {
  const all = fold(within.filter(Boolean).join(" "));
  return fold(text)
    .split(/\s+/)
    .every((w) => all.includes(w));
}
