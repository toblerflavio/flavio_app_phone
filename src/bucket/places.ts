/** The zoos and roller coasters to pick from, from OpenStreetMap (made by tools/places.mjs from the PC
 * app's lists). index.html names the files, so the service worker keeps them for use without reception. */
import type { Place } from "./logic.ts";

const loaded: Record<string, Promise<Place[]>> = {};

export function loadPlaces(list: string): Promise<Place[]> {
  const file = document.querySelector<HTMLLinkElement>(`link[data-list="${CSS.escape(list)}"]`)?.href;
  if (!file) return Promise.resolve([]);
  loaded[list] ??= fetch(file)
    .then((r) => (r.ok ? (r.json() as Promise<Place[]>) : Promise.reject(new Error("no list"))))
    .catch((e) => {
      delete loaded[list];
      throw e;
    });
  return loaded[list];
}
