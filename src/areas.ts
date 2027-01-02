/** All areas, in the order they are exchanged. */
import { useSyncExternalStore } from "react";
import type { Applied, Area, Change } from "./core/area.ts";
import { bucket } from "./bucket/area.ts";
import { collections } from "./collections/area.ts";
import { shopping } from "./shopping/area.ts";
import { plan, sport } from "./today/area.ts";

export const areas = [shopping, sport, plan, bucket, collections] as unknown as Area<Applied, Change>[];

/** How many changes the PC hasn't confirmed yet. */
export function useOpenChanges(): number {
  for (const a of areas) useSyncExternalStore(a.subscribe, a.snapshot);
  return areas.reduce((n, a) => n + a.pending.length, 0);
}
