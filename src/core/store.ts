/** Small things kept on the phone (localStorage). Other apps share the github.io address, hence
 * the prefix. */
const PREFIX = "flavio_app_phone.";

export function load<T>(name: string): T | null {
  try {
    return JSON.parse(localStorage.getItem(PREFIX + name) ?? "null") as T | null;
  } catch {
    return null;
  }
}
export function save(name: string, value: unknown): void {
  if (value === null || value === undefined) localStorage.removeItem(PREFIX + name);
  else localStorage.setItem(PREFIX + name, JSON.stringify(value));
}
export function clearAll(): void {
  for (const k of Object.keys(localStorage)) if (k.startsWith(PREFIX)) localStorage.removeItem(k);
}
export const isOurs = (key: string | null) => key === null || key.startsWith(PREFIX);

export const newId = () => crypto.randomUUID().replaceAll("-", "");
