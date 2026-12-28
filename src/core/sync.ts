/** Keeps all areas in step with Google Drive while the app is open and logged in. */
import { useSyncExternalStore } from "react";
import type { Applied, Area, Change } from "./area.ts";
import { accessToken } from "./auth.ts";
import { WrongKey } from "./crypto.ts";
import { LoginNeeded } from "./drive.ts";
import { syncPhotos } from "./photos.ts";
import { isOurs, load, save } from "./store.ts";

export interface Status {
  busy: boolean;
  login: boolean; // a tap on "Anmelden" is needed
  error: string | null;
  at: number | null; // last time it worked
}
let status: Status = { busy: false, login: !accessToken(), error: null, at: load<number>("synced") };
const listeners = new Set<() => void>();
function set(x: Partial<Status>) {
  status = { ...status, ...x };
  listeners.forEach((f) => f());
}
export const useStatus = () => useSyncExternalStore((f) => (listeners.add(f), () => void listeners.delete(f)), () => status);
export const showError = (error: string) => set({ error });

const EVERY = 15000;
let areas: Area<Applied, Change>[] = [];
let again = false;
let soon: ReturnType<typeof setTimeout> | undefined;

export async function sync(): Promise<void> {
  const key = load<string>("key");
  if (!key) return;
  if (!accessToken()) return set({ login: true });
  if (!navigator.onLine) return;
  if (status.busy) {
    again = true;
    return;
  }
  set({ busy: true, login: false });
  try {
    for (const a of areas) await a.sync(key);
    const at = Date.now();
    save("synced", at);
    set({ error: null, at });
    // after everything else, one at a time: what is typed meanwhile doesn't wait for all of them
    if (await syncPhotos(key, () => new Set(areas.flatMap((a) => a.pending.flatMap((c) => c.photo ?? []))))) again = true;
  } catch (e) {
    if (e instanceof LoginNeeded) set({ login: true });
    else if (e instanceof WrongKey) set({ error: "Der Schlüssel passt nicht zu dem auf dem PC. Du kannst ihn in den Einstellungen neu eingeben." });
    else if (!(e instanceof TypeError)) set({ error: (e as Error).message }); // TypeError: no reception, tried again
  } finally {
    set({ busy: false });
    if (again) {
      again = false;
      void sync();
    }
  }
}

export function start(all: Area<Applied, Change>[]): void {
  areas = all;
  for (const a of all)
    a.onChange = () => {
      clearTimeout(soon);
      soon = setTimeout(sync, 1000);
    };
  const look = () => document.visibilityState === "visible" && void sync();
  document.addEventListener("visibilitychange", look);
  window.addEventListener("online", look);
  window.addEventListener("storage", (e) => isOurs(e.key) && all.forEach((a) => a.reload())); // open twice
  setInterval(look, EVERY);
  look();
}
