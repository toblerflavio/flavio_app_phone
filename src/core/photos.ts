/** Photos on their way to the PC. They wait in the phone's database (IndexedDB), as localStorage is
 * too small, and each goes to Google Drive as an encrypted file of its own. A change that names a
 * photo (`photo`) keeps it; once the PC has confirmed that change, the file and the photo here are
 * deleted. */
import { encryptBytes } from "./crypto.ts";
import { findIn, remove, upload, withFiles } from "./drive.ts";
import { newId } from "./store.ts";

interface Photo {
  id: string;
  blob: Blob;
  at: number;
  sent: string | null; // to which folder and with which key
  file: string | null; // its id in Google Drive
}
const DB = "flavio_app_phone";
const STORE = "photos";
const NEW = 60000; // the change that names a photo comes a moment after it

const asked = <T>(r: IDBRequest<T>) =>
  new Promise<T>((ok, fail) => {
    r.onsuccess = () => ok(r.result);
    r.onerror = () => fail(r.error);
  });
async function store<T>(mode: IDBTransactionMode, f: (s: IDBObjectStore) => IDBRequest<T>): Promise<T> {
  const open = indexedDB.open(DB, 1);
  open.onupgradeneeded = () => open.result.createObjectStore(STORE, { keyPath: "id" });
  const db = await asked(open);
  try {
    const tx = db.transaction(STORE, mode);
    const done = new Promise<void>((ok, fail) => {
      tx.oncomplete = () => ok();
      tx.onabort = () => fail(tx.error ?? new Error("Speicher"));
    });
    const [result] = await Promise.all([asked(f(tx.objectStore(STORE))), done]);
    return result;
  } finally {
    db.close();
  }
}

export const photoBlob = async (id: string): Promise<Blob | null> => ((await store("readonly", (s) => s.get(id))) as Photo | undefined)?.blob ?? null;
export const dropPhotos = () => store("readwrite", (s) => s.clear());

/** Keeps a photo, made smaller first (which also takes out where it was taken); returns its id. */
export async function keepPhoto(file: Blob): Promise<string> {
  const photo: Photo = { id: newId(), blob: await shrink(file), at: Date.now(), sent: null, file: null };
  try {
    await store("readwrite", (s) => s.put(photo));
  } catch {
    throw new Error("Das Foto konnte nicht gespeichert werden. Ist der Speicher des Handys voll?");
  }
  return photo.id;
}

/** The PC app does the same (modules/yearplan/api.ts). */
async function shrink(file: Blob, max = 1600): Promise<Blob> {
  let bitmap: ImageBitmap;
  try {
    bitmap = await createImageBitmap(file, { imageOrientation: "from-image" });
  } catch {
    throw new Error("Dieses Foto lässt sich hier nicht öffnen.");
  }
  const scale = Math.min(1, max / Math.max(bitmap.width, bitmap.height));
  const canvas = document.createElement("canvas");
  canvas.width = Math.round(bitmap.width * scale);
  canvas.height = Math.round(bitmap.height * scale);
  canvas.getContext("2d")!.drawImage(bitmap, 0, 0, canvas.width, canvas.height);
  bitmap.close();
  return new Promise((ok, fail) => canvas.toBlob((b) => (b ? ok(b) : fail(new Error("Das Foto konnte nicht verkleinert werden."))), "image/jpeg", 0.82));
}

/** Deletes what the PC has, then sends one photo. True: there are more to send. wanted: the photos
 * that open changes name. */
export async function syncPhotos(key: string, wanted: () => Set<string>): Promise<boolean> {
  const all = (await store("readonly", (s) => s.getAll())) as Photo[];
  if (!all.length) return false;
  const open = wanted();
  for (const p of all) {
    if (open.has(p.id) || Date.now() - p.at < NEW) continue;
    if (p.file) await remove(p.file);
    await store("readwrite", (s) => s.delete(p.id));
  }
  return withFiles([], async ({ folder }) => {
    const to = `${folder} ${key}`;
    const left = all.filter((p) => open.has(p.id) && p.sent !== to).sort((a, b) => a.at - b.at);
    const p = left[0];
    if (!p) return false;
    const name = `photo_${p.id}.bin`;
    const file = await upload(name, folder, await findIn(name, folder), await encryptBytes(key, name, await p.blob.arrayBuffer()));
    await store("readwrite", (s) => s.put({ ...p, sent: to, file }));
    return left.length > 1;
  });
}
