/** The same encryption as backend/hub/phone.py in flavio_app: AES-128-GCM, with the file's name
 * protected too. The key is typed in once, as 26 letters and digits (base32). */
const LETTERS = "ABCDEFGHIJKLMNOPQRSTUVWXYZ234567";

export class WrongKey extends Error {}

export function keyBytes(typed: string): Uint8Array<ArrayBuffer> | null {
  const k = typed.replace(/[\s-]/g, "").toUpperCase();
  if (!/^[A-Z2-7]{26}$/.test(k)) return null;
  const out = new Uint8Array(16);
  let bits = 0;
  let value = 0;
  let n = 0;
  for (const c of k) {
    value = ((value << 5) | LETTERS.indexOf(c)) & 0xfff;
    bits += 5;
    if (bits >= 8 && n < 16) {
      bits -= 8;
      out[n++] = (value >> bits) & 0xff;
    }
  }
  return out;
}

const fromB64 = (s: string) => Uint8Array.from(atob(s), (c) => c.charCodeAt(0));
function toB64(b: Uint8Array): string {
  let s = "";
  for (const x of b) s += String.fromCharCode(x);
  return btoa(s);
}

function aes(key: string): Promise<CryptoKey> {
  const raw = keyBytes(key);
  if (!raw) throw new WrongKey();
  return crypto.subtle.importKey("raw", raw, "AES-GCM", false, ["encrypt", "decrypt"]);
}
const params = (iv: Uint8Array<ArrayBuffer>, name: string) => ({ name: "AES-GCM", iv, additionalData: new TextEncoder().encode(name) });

export async function encrypt(key: string, name: string, data: unknown): Promise<string> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  const box = await crypto.subtle.encrypt(params(iv, name), await aes(key), new TextEncoder().encode(JSON.stringify(data)));
  return JSON.stringify({ v: 1, iv: toB64(iv), data: toB64(new Uint8Array(box)) });
}

/** For photos: the 12 random bytes, then the encrypted content. */
export async function encryptBytes(key: string, name: string, data: ArrayBuffer): Promise<Blob> {
  const iv = crypto.getRandomValues(new Uint8Array(12));
  return new Blob([iv, await crypto.subtle.encrypt(params(iv, name), await aes(key), data)]);
}

/** null: nothing in it yet. */
export async function decrypt<T>(key: string, name: string, text: string): Promise<T | null> {
  const k = await aes(key);
  try {
    const box = JSON.parse(text || "{}");
    if (!box.data) return null;
    return JSON.parse(new TextDecoder().decode(await crypto.subtle.decrypt(params(fromB64(box.iv), name), k, fromB64(box.data))));
  } catch {
    throw new WrongKey();
  }
}
