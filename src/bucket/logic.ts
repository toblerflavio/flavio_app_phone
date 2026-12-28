/** The small bucket list: open goals, and those reached lately. The PC's side:
 * backend/modules/bucket/phone.py. */
import type { Applied, Change } from "../core/area.ts";

export interface Category {
  id: number;
  name: string;
}
export interface Goal {
  uid: string;
  category: number;
  title: string;
  done_on: string | null; // yyyy-mm-dd
  auto: boolean; // reached by itself: a list, a number, the weight
  count: number | null; // lists and numbers: how many so far …
  target: number | null; // … of how many
}
export interface State extends Applied {
  categories: Category[];
  items: Goal[];
}
export type BucketChange = Change & ({ type: "item.add"; uid: string; category: number | null; title: string } | { type: "item.done"; uid: string; done_on: string | null });

export interface Group extends Category {
  open: Goal[];
}

/** The PC's goals with the changes made here since: the open ones by category, and the reached ones,
 * newest first. */
export function view(state: State | null, pending: BucketChange[]): { groups: Group[]; reached: Goal[] } {
  const categories = state?.categories ?? [];
  const goals = (state?.items ?? []).map((g) => ({ ...g }));
  for (const c of pending) {
    const old = goals.find((g) => g.uid === c.uid);
    if (c.type === "item.done") {
      if (old && !old.auto) old.done_on = c.done_on;
    } else if (!old) goals.push({ uid: c.uid, category: c.category ?? categories[0]?.id ?? 0, title: c.title, done_on: null, auto: false, count: null, target: null });
  }
  const known = new Set(categories.map((c) => c.id));
  const groups = categories.map((c) => ({ ...c, open: goals.filter((g) => !g.done_on && g.category === c.id) }));
  const rest = goals.filter((g) => !g.done_on && !known.has(g.category));
  if (rest.length) groups.push({ id: 0, name: "Allgemein", open: rest });
  return {
    groups: groups.filter((g) => g.open.length),
    reached: goals.filter((g) => g.done_on).sort((a, b) => b.done_on!.localeCompare(a.done_on!)),
  };
}

export function dayLabel(d: string): string {
  return new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "numeric", year: "numeric" }).format(new Date(`${d}T00:00:00`));
}
