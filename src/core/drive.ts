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
export const write = (id: string, text: string) => call(`upload/drive/v3/files/${id}?uploadType=media`, { method: "PATCH", headers: JSON_TYPE, body: text });

type Ids = Record<string, string>;

/** Runs f with the ids of these files; makes what is missing, also when it was deleted in Drive. */
export async function withFiles<T>(names: string[], f: (ids: Ids) => Promise<T>): Promise<T> {
  const known = load<Ids>("files") ?? {};
  if (names.every((n) => known[n])) {
    try {
      return await f(known);
    } catch (e) {
      if (!(e instanceof NotFound)) throw e;
    }
  }
  const type = "application/vnd.google-apps.folder";
  const folder = (await find(`name='${FOLDER}' and mimeType='${type}'`)) ?? (await create({ name: FOLDER, mimeType: type }));
  const ids: Ids = {};
  for (const n of names) {
    ids[n] = (await find(`name='${n}' and '${folder}' in parents`)) ?? "";
    if (!ids[n]) {
      ids[n] = await create({ name: n, parents: [folder], mimeType: "application/json" });
      await write(ids[n], "{}");
    }
  }
  save("files", { ...known, ...ids });
  return f(ids);
}
