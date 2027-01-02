/** What you have and want of the collections, to search in, and the living dex. The PC's side:
 * backend/modules/collections/phone.py. */
import type { Applied, Change } from "../core/area.ts";
import { fold, has } from "../core/text.ts";

export type Status = "owned" | "preordered" | "wanted";
export interface Collection {
  id: number;
  name: string;
  icon: string | null;
  kind: string; // games, boardgames, books, …
  fields: { id: string; name: string }[];
}
/** A thing of a collection; what it doesn't have is left out. */
export interface Thing {
  uid: string;
  collection: number;
  name: string;
  status: Status;
  quantity?: number;
  notes?: string | null;
  fields?: Record<string, string | number>; // by the ids of the collection's fields
  platforms?: [name: string, format: string][]; // games
  expansion?: boolean; // board games
  base?: string | null; // … the name of its game
  new?: boolean; // not completed on the PC yet: may be changed and deleted here
  photo?: string; // on its way to the PC (core/photos.ts)
}
/** have: its place in the living dex (null: this form has none). */
export type Pokemon = [key: string, nr: number, name: string, have: 0 | 1 | null, extra: number, shiny: number];
export interface Dex {
  name: string;
  list: Pokemon[];
}
export interface State extends Applied {
  collections: Collection[];
  items: Thing[];
  pokemon: Dex | null;
}
export type CollectionsChange = Change &
  (
    | { type: "item.add"; uid: string; collection: number; name: string; status: "owned" | "wanted"; notes: string }
    | { type: "item.set"; uid: string; name?: string; notes?: string; status?: Status; acquired?: string }
    | { type: "item.photo"; uid: string; photo: string }
    | { type: "item.delete"; uid: string }
    | { type: "pokemon.set"; key: string; have: boolean }
  );

/** Whether the phone may change or delete it: wishes, and what isn't completed on the PC yet. */
export const open = (t: Thing) => t.status !== "owned" || !!t.new;

const byName = (a: Thing, b: Thing) => a.name.localeCompare(b.name, "de", { sensitivity: "base", numeric: true });

/** What the PC sent with the changes made here since. */
export function view(state: State | null, pending: CollectionsChange[]): { collections: Collection[]; things: Thing[]; dex: Dex | null } {
  const collections = state?.collections ?? [];
  const things = new Map((state?.items ?? []).map((t) => [t.uid, t]));
  const ticked = new Map<string, 0 | 1>();
  for (const c of pending) {
    if (c.type === "pokemon.set") {
      ticked.set(c.key, c.have ? 1 : 0);
      continue;
    }
    const old = things.get(c.uid);
    if (c.type === "item.add") {
      if (!old) things.set(c.uid, { uid: c.uid, collection: c.collection, name: c.name, status: c.status, notes: c.notes || null, new: true });
    } else if (!old || !open(old)) continue;
    else if (c.type === "item.delete") things.delete(c.uid);
    else if (c.type === "item.photo") things.set(c.uid, { ...old, photo: c.photo });
    else things.set(c.uid, { ...old, name: c.name ?? old.name, notes: c.notes === undefined ? old.notes : c.notes || null, status: c.status ?? old.status, new: true });
  }
  const known = new Set(collections.map((c) => c.id));
  const dex = state?.pokemon ?? null;
  return {
    collections,
    // one of a collection that is gone: under the first one
    things: [...things.values()].map((t) => (known.has(t.collection) || !collections[0] ? t : { ...t, collection: collections[0].id })).sort(byName),
    dex: dex && { ...dex, list: dex.list.map((p): Pokemon => (p[3] !== null && ticked.has(p[0]) ? [p[0], p[1], p[2], ticked.get(p[0])!, p[4], p[5]] : p)) },
  };
}

const platform = ([name, format]: [string, string]) => (format === "digital" ? `${name} (digital)` : name);

/** All that is known about it, with names: for its page. */
export function details(t: Thing, c: Collection | undefined): [string, string][] {
  const out: [string, string][] = [];
  if (t.platforms) out.push(["Plattform", t.platforms.map(platform).join(", ")]);
  if (t.expansion) out.push(["Erweiterung", t.base ? `zu ${t.base}` : "ja"]);
  for (const f of c?.fields ?? []) if (t.fields?.[f.id] !== undefined) out.push([f.name, String(t.fields[f.id])]);
  if (t.quantity) out.push(["Anzahl", String(t.quantity)]);
  return out;
}

/** One line under its name, to tell things apart. */
export function line(t: Thing, c: Collection | undefined): string {
  const f = t.fields ?? {};
  const parts: (string | false | undefined)[] = [t.platforms?.map(platform).join(", "), t.expansion && (t.base ? `Erweiterung zu ${t.base}` : "Erweiterung")];
  if (c?.kind === "boardgames") {
    if (f.f1 ?? f.f2) parts.push(`${[...new Set([f.f1, f.f2].filter((x) => x !== undefined))].join("–")} Spieler`);
    if (f.f3) parts.push(`${f.f3} Min.`);
  } else for (const x of c?.fields ?? []) if (typeof f[x.id] === "string") parts.push(f[x.id] as string);
  return parts.filter(Boolean).join(" · ");
}

/** The things with every word of the text somewhere, those whose name starts with it first. */
export function findThings(things: Thing[], collections: Collection[], text: string): Thing[] {
  const q = fold(text.trim());
  const by = new Map(collections.map((c) => [c.id, c]));
  const found = things.filter((t) => has(text, t.name, t.notes, ...details(t, by.get(t.collection)).map(([, value]) => value)));
  const starts = (t: Thing) => (fold(t.name).startsWith(q) ? 0 : 1);
  return found.sort((a, b) => starts(a) - starts(b)); // keeps the order by name otherwise
}

/** Pokémon by name or number. */
export function findPokemon(list: Pokemon[], text: string): Pokemon[] {
  const q = text.trim().replace(/^#/, "");
  if (/^\d+$/.test(q)) return list.filter((p) => p[1] === Number(q));
  const starts = (p: Pokemon) => (fold(p[2]).startsWith(fold(q)) ? 0 : 1);
  return list.filter((p) => has(q, p[2])).sort((a, b) => starts(a) - starts(b));
}
export const missing = (dex: Dex) => dex.list.filter((p) => p[3] === 0);

/** What you have of it, in words. */
export function owned([, , , have, extra, shiny]: Pokemon): string {
  const more = [extra > 0 && (have ? `${extra} weitere` : `${extra} ausserhalb`), shiny > 0 && `${shiny} Shiny`];
  return [have === 1 ? "im Living Dex" : have === 0 && "fehlt im Living Dex", ...more].filter(Boolean).join(" · ");
}
