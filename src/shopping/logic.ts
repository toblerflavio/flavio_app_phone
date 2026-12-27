/** The shopping lists as the phone shows them. The PC's side: backend/modules/shopping/phone.py. */
import type { Applied, Change } from "../core/area.ts";

export interface Item {
  uid: string;
  text: string; // as typed
  name: string; // without the amount
  amount: string;
  done: boolean;
  recipes: string[]; // the dishes it is for
}
export interface List {
  uid: string;
  name: string;
  day: string | null; // yyyy-mm-dd
  items: Item[];
}
export interface State extends Applied {
  lists: List[];
  known: string[]; // typed before, most used first
}
export type ShoppingChange = Change &
  (
    | { type: "list.add"; uid: string; name: string; day: string | null }
    | { type: "list.set"; uid: string; name?: string; day?: string | null }
    | { type: "list.delete"; uid: string }
    | { type: "item.add"; uid: string; list: string; text: string }
    | { type: "item.set"; uid: string; text?: string; list?: string; done?: boolean }
    | { type: "item.delete"; uid: string }
  );

const line = (uid: string, text: string): Item => ({ uid, text, name: text, amount: "", done: false, recipes: [] });

/** The PC's lists with the changes made here since. Open lines first, like on the PC. */
export function view(state: State | null, pending: ShoppingChange[]): List[] {
  const lists: List[] = (state?.lists ?? []).map((l) => ({ ...l, items: [...l.items] }));
  const home = (uid: string) => lists.find((l) => l.items.some((i) => i.uid === uid));
  for (const c of pending) {
    if (c.type === "list.add") {
      if (!lists.some((l) => l.uid === c.uid)) lists.push({ uid: c.uid, name: c.name, day: c.day, items: [] });
      continue;
    }
    if (c.type === "list.set" || c.type === "list.delete") {
      const i = lists.findIndex((l) => l.uid === c.uid);
      if (i < 0) continue;
      if (c.type === "list.delete") lists.splice(i, 1);
      else lists[i] = { ...lists[i], name: c.name ?? lists[i].name, day: c.day === undefined ? lists[i].day : c.day };
      continue;
    }
    if (c.type === "item.add") {
      if (!home(c.uid)) lists.find((l) => l.uid === c.list)?.items.push(line(c.uid, c.text));
      continue;
    }
    const from = home(c.uid);
    if (!from) continue;
    const at = from.items.findIndex((i) => i.uid === c.uid);
    if (c.type === "item.delete") {
      from.items.splice(at, 1);
      continue;
    }
    const old = from.items[at];
    const item = { ...old, ...(c.text !== undefined && c.text !== old.text ? { text: c.text, name: c.text, amount: "" } : {}), done: c.done ?? old.done };
    const to = lists.find((l) => l.uid === c.list) ?? from;
    if (to === from) from.items[at] = item;
    else {
      from.items.splice(at, 1);
      to.items.push(item);
    }
  }
  for (const l of lists) l.items = [...l.items.filter((i) => !i.done), ...l.items.filter((i) => i.done)];
  return lists;
}

export const openCount = (l: List) => l.items.filter((i) => !i.done).length;

const MATCHES = 6;

/** What to offer while typing: things with a word that starts like this and that aren't open on the
 * list. An amount typed first ("2 Mi") is kept. */
export function matches(typed: string, known: string[], items: Item[]): string[] {
  const [, amount, start] = /^\s*(\d\S*\s+)?(.*)$/.exec(typed)!;
  const q = start.trim().toLowerCase();
  if (!q) return [];
  const there = new Set(items.filter((i) => !i.done).map((i) => i.name.toLowerCase()));
  const found = known.filter((k) => !there.has(k.toLowerCase()) && ` ${k.toLowerCase()}`.includes(` ${q}`));
  const first = (k: string) => (k.toLowerCase().startsWith(q) ? 0 : 1);
  return found.sort((a, b) => first(a) - first(b)).slice(0, MATCHES).map((k) => (amount ?? "") + k);
}

export function dayLabel(d: string, today = new Date()): string {
  const x = new Date(`${d}T00:00:00`);
  const year = x.getFullYear() === today.getFullYear() ? undefined : "numeric";
  return new Intl.DateTimeFormat("de-CH", { weekday: "short", day: "numeric", month: "short", year }).format(x);
}
