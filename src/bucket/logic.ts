/** The bucket list: open goals, those reached lately, and the entries of lists and collections. The
 * PC's side: backend/modules/bucket/phone.py. */
import type { Applied, Change } from "../core/area.ts";

export interface Category {
  id: number;
  name: string;
}
export interface Entry {
  uid: string;
  name: string;
  grp: string | null; // of the entries with the same one, one is enough
  done: boolean;
  done_on: string | null; // may be unknown
  fixed: boolean; // ticked by the PC's collections
  place: string | null; // which one of the list it is
  town: string | null;
}
export type Kind = "single" | "weight" | "checklist" | "collect" | "counter" | "streets" | "places" | "owned";
export interface Goal {
  uid: string;
  category: number;
  title: string;
  done_on: string | null; // yyyy-mm-dd
  auto: boolean; // reached by itself: a list, a number, the weight
  count: number | null; // lists and numbers: how many so far …
  target: number | null; // … of how many
  // all below: not there until the PC has sent them once
  kind?: Kind;
  notes?: string | null;
  town?: string | null;
  iso?: string | null;
  lat?: number | null;
  lon?: number | null;
  list?: string | null; // collections: the list to pick from ("zoos", "coasters")
  entries?: Entry[]; // lists and collections only
}
export interface State extends Applied {
  categories: Category[];
  items: Goal[];
}
export type BucketChange = Change &
  (
    | { type: "item.add"; uid: string; category: number | null; title: string; notes?: string }
    | { type: "item.set"; uid: string; category?: number; title?: string; notes?: string }
    | { type: "item.done"; uid: string; done_on: string | null }
    | { type: "item.delete"; uid: string }
    | { type: "entry.add"; uid: string; item: string; name: string; done_on: string; place: string | null; town?: string | null }
    | { type: "entry.set"; uid: string; done_on: string | null; name?: string }
    | { type: "entry.delete"; uid: string }
  );

export interface Group extends Category {
  open: Goal[];
}

/** How many of a list or collection are done. */
export function countDone(entries: Entry[]): number {
  return new Set(entries.filter((e) => e.done).map((e) => (e.grp ? `grp ${e.grp}` : `uid ${e.uid}`))).size;
}

/** The PC's goals with the changes made here since: the open ones by category, and the reached ones,
 * newest first. */
export function view(state: State | null, pending: BucketChange[]): { groups: Group[]; reached: Goal[] } {
  const categories = state?.categories ?? [];
  let goals: Goal[] = (state?.items ?? []).map((g) => ({ ...g, ...(g.entries && { entries: g.entries.map((e) => ({ ...e })) }) }));
  const touched = new Set<Goal>();
  for (const c of pending) {
    if (c.type === "entry.add") {
      const g = goals.find((x) => x.uid === c.item);
      if (!g?.entries || g.entries.some((e) => e.uid === c.uid || (c.place && e.place === c.place))) continue;
      g.entries.push({ uid: c.uid, name: c.name, grp: null, done: true, done_on: c.done_on, fixed: false, place: c.place, town: c.town ?? null });
      touched.add(g);
    } else if (c.type === "entry.set" || c.type === "entry.delete") {
      const g = goals.find((x) => x.entries?.some((e) => e.uid === c.uid));
      const e = g?.entries?.find((x) => x.uid === c.uid);
      if (!g?.entries || !e) continue;
      if (c.type === "entry.delete") g.entries = g.entries.filter((x) => x !== e);
      else Object.assign(e, { done: c.done_on !== null, done_on: c.done_on, name: c.name ?? e.name });
      touched.add(g);
    } else {
      const old = goals.find((g) => g.uid === c.uid);
      if (c.type === "item.add") {
        if (!old) goals.push({ uid: c.uid, category: c.category ?? categories[0]?.id ?? 0, title: c.title, notes: c.notes || null, done_on: null, auto: false, count: null, target: null, kind: "single" });
      } else if (!old) continue;
      else if (c.type === "item.set") {
        old.title = c.title ?? old.title;
        old.category = c.category ?? old.category;
        if (c.notes !== undefined) old.notes = c.notes || null;
      } else if (old.auto) continue;
      else if (c.type === "item.done") old.done_on = c.done_on;
      else goals = goals.filter((g) => g !== old);
    }
  }
  for (const g of touched) g.count = countDone(g.entries!);
  const known = new Set(categories.map((c) => c.id));
  const groups = categories.map((c) => ({ ...c, open: goals.filter((g) => !g.done_on && g.category === c.id) }));
  const rest = goals.filter((g) => !g.done_on && !known.has(g.category));
  if (rest.length) groups.push({ id: 0, name: "Allgemein", open: rest });
  return {
    groups: groups.filter((g) => g.open.length),
    reached: goals.filter((g) => g.done_on).sort((a, b) => b.done_on!.localeCompare(a.done_on!)),
  };
}

/** The entries in groups, in the order they come. Those without one: under "". */
export function byGroup(entries: Entry[]): [string, Entry[]][] {
  const out = new Map<string, Entry[]>();
  for (const e of entries) out.set(e.grp ?? "", [...(out.get(e.grp ?? "") ?? []), e]);
  return [...out];
}

export function dayLabel(d: string): string {
  return new Intl.DateTimeFormat("de-CH", { day: "numeric", month: "numeric", year: "numeric" }).format(new Date(`${d}T00:00:00`));
}
export function country(iso: string | null | undefined): string {
  if (!iso || !/^[A-Z]{2}$/.test(iso)) return "";
  return new Intl.DisplayNames(["de-CH"], { type: "region" }).of(iso) ?? iso;
}
export const where = (town: string | null | undefined, iso: string | null | undefined) => [town, country(iso)].filter(Boolean).join(", ");

// ---------------------------------------------------------------- search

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

/** A zoo or roller coaster of the lists that come with the app: id, name, country, town or park, size. */
export type Place = [id: string, name: string, iso: string | null, town: string | null, size: number];

const keys = new WeakMap<Place, string>(); // to search in: thousands of names at each letter

/** The places with every word in name or town, the ones that start with it and the big ones first. */
export function findPlaces(list: Place[], text: string, n = 12): Place[] {
  const q = fold(text.trim());
  if (q.length < 2) return [];
  const rank = ([, name, , town, size]: Place) => size * 2 + (fold(name).startsWith(q) ? 3 : 0) + (town && fold(town) === q ? 3 : 0);
  const words = q.split(/\s+/);
  return list
    .filter((p) => {
      let key = keys.get(p);
      if (key === undefined) keys.set(p, (key = fold(`${p[1]} ${p[3] ?? ""}`)));
      return words.every((w) => key.includes(w));
    })
    .map((p) => ({ p, r: rank(p) }))
    .sort((a, b) => b.r - a.r)
    .slice(0, n)
    .map((x) => x.p);
}
