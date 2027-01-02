/** The files in Google Drive. This app makes them all, because it only sees what it made. */
import { accessToken, dropToken } from "./auth.ts";
import { FOLDER } from "./config.ts";
import { load, save } from "./store.ts";

export class LoginNeeded extends Error {}
class NotFound extends Error {}

async function call(path: string, init: RequestInit = {}): Promise<Response> {
  const token = accessToken();
  if (!token) throw new LoginNeeded();
  const r = await fetch(`https://www.googleapis.com/${path}`, { ...init, cache: "no-store", headers: { ...init.headers, Authorization: `Bearer ${token}` } });
  if (r.status === 401) {
    dropToken();
    throw new LoginNeeded();
  }
  if (r.status === 404) throw new NotFound();
  if (!r.ok) throw new Error(`Google Drive antwortet mit Fehler ${r.status}.`);
  return r;
}
const JSON_TYPE = { "Content-Type": "application/json" };

async function find(q: string): Promise<string | null> {
  const p = new URLSearchParams({ q: `${q} and trashed=false`, fields: "files(id)", orderBy: "createdTime" });
  return (await (await call(`drive/v3/files?${p}`)).json()).files[0]?.id ?? null;
}
const create = async (meta: object): Promise<string> => (await (await call("drive/v3/files?fields=id", { method: "POST", headers: JSON_TYPE, body: JSON.stringify(meta) })).json()).id;

export const read = async (id: string) => (await call(`drive/v3/files/${id}?alt=media`)).text();
/** Changes with the content of a file: what didn't change isn't loaded again. */
export const checksum = async (id: string): Promise<string | null> => (await (await call(`drive/v3/files/${id}?fields=md5Checksum`)).json()).md5Checksum ?? null;
export const write = (id: string, text: string) => call(`upload/drive/v3/files/${id}?uploadType=media`, { method: "PATCH", headers: JSON_TYPE, body: text });

const type = "application/octet-stream";
/** Writes a whole file at once: a new one, or over the one with this id. Returns its id. */
export async function upload(name: string, folder: string, id: string | null, content: Blob): Promise<string> {
  if (id) {
    await call(`upload/drive/v3/files/${id}?uploadType=media`, { method: "PATCH", headers: { "Content-Type": type }, body: content });
    return id;
  }
  const edge = "flavio_app_phone_part";
  const meta = JSON.stringify({ name, parents: [folder], mimeType: type });
  const body = new Blob([`--${edge}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${meta}\r\n--${edge}\r\nContent-Type: ${type}\r\n\r\n`, content, `\r\n--${edge}--`]);
  return (await (await call("upload/drive/v3/files?uploadType=multipart&fields=id", { method: "POST", headers: { "Content-Type": `multipart/related; boundary=${edge}` }, body })).json()).id;
}
export async function remove(id: string): Promise<void> {
  try {
    await call(`drive/v3/files/${id}`, { method: "DELETE" });
  } catch (e) {
    if (!(e instanceof NotFound)) throw e; // already gone
  }
}
export const findIn = (name: string, folder: string) => find(`name='${name}' and '${folder}' in parents`);

type Ids = Record<string, string>;

/** Runs f with the ids of these files and of their folder ("folder"); makes what is missing, also when it was deleted in Drive. */
export async function withFiles<T>(names: string[], f: (ids: Ids) => Promise<T>): Promise<T> {
  const known = load<Ids>("files") ?? {};
  if (known.folder && names.every((n) => known[n])) {
    try {
      return await f(known);
    } catch (e) {
      if (!(e instanceof NotFound)) throw e;
    }
  }
  const kind = "application/vnd.google-apps.folder";
  const folder = (await find(`name='${FOLDER}' and mimeType='${kind}'`)) ?? (await create({ name: FOLDER, mimeType: kind }));
  const ids: Ids = { folder };
  for (const n of names) {
    ids[n] = (await findIn(n, folder)) ?? "";
    if (!ids[n]) {
      ids[n] = await create({ name: n, parents: [folder], mimeType: "application/json" });
      await write(ids[n], "{}");
    }
  }
  save("files", { ...known, ...ids });
  return f(ids);
}
