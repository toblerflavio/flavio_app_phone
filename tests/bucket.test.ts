import assert from "node:assert/strict";
import { test } from "node:test";
import { byGroup, country, findPlaces, view, type Entry, type Goal, type Place, type State } from "../src/bucket/logic.ts";
import { has } from "../src/core/text.ts";

const goal = (uid: string, category: number, x: Partial<Goal> = {}): Goal => ({ uid, category, title: uid, done_on: null, auto: false, count: null, target: null, ...x });
const STATE: State = {
  applied: [],
  categories: [{ id: 1, name: "Reisen" }, { id: 2, name: "Leer" }],
  items: [goal("Wale", 1), goal("Zoos", 1, { auto: true, count: 3, target: 10 }), goal("Prag", 1, { done_on: "2026-12-01" })],
};
const show = (v: ReturnType<typeof view>) => [...v.groups.map((g) => `${g.name}: ${g.open.map((i) => i.uid).join()}`), `reached: ${v.reached.map((i) => i.uid).join()}`];

test("shows the PC's goals with the changes made here", () => {
  assert.deepEqual(show(view(STATE, [])), ["Reisen: Wale,Zoos", "reached: Prag"]);
  const seen = view(STATE, [
    { id: "1", type: "item.add", uid: "Neu", category: 2, title: "Neu" },
    { id: "2", type: "item.done", uid: "Wale", done_on: "2026-12-28" },
    { id: "3", type: "item.done", uid: "Zoos", done_on: "2026-12-28" }, // counts by itself
    { id: "4", type: "item.done", uid: "Prag", done_on: null },
    { id: "5", type: "item.done", uid: "gone", done_on: "2026-12-28" },
  ]);
  assert.deepEqual(show(seen), ["Reisen: Zoos,Prag", "Leer: Neu", "reached: Wale"]);
  assert.equal(STATE.items[0].done_on, null); // the PC's goals stay as they are
  assert.deepEqual(show(view(null, [])), ["reached: "]);
});
test("a goal whose category is gone is still there", () => {
  assert.deepEqual(show(view(STATE, [{ id: "1", type: "item.add", uid: "Neu", category: 9, title: "Neu" }])), ["Reisen: Wale,Zoos", "Allgemein: Neu", "reached: Prag"]);
});
test("goals changed and deleted here", () => {
  const seen = view(STATE, [
    { id: "1", type: "item.add", uid: "Neu", category: 1, title: "Neu", notes: "Notiz" },
    { id: "2", type: "item.set", uid: "Neu", title: "Neuer", notes: "" },
    { id: "3", type: "item.set", uid: "Zoos", category: 2 },
    { id: "4", type: "item.delete", uid: "Zoos" }, // only on the PC
    { id: "5", type: "item.delete", uid: "Prag" },
    { id: "6", type: "item.set", uid: "gone", title: "x" },
  ]);
  assert.deepEqual(show(seen), ["Reisen: Wale,Neu", "Leer: Zoos", "reached: "]);
  const g = seen.groups[0].open[1];
  assert.deepEqual([g.title, g.notes], ["Neuer", null]);
});

const entry = (uid: string, x: Partial<Entry> = {}): Entry => ({ uid, name: uid, grp: null, done: false, done_on: null, fixed: false, place: null, town: null, ...x });
test("entries ticked, added and deleted here count at once", () => {
  const state: State = {
    ...STATE,
    items: [
      goal("Park", 1, { auto: true, kind: "checklist", count: 1, target: 3, entries: [entry("a", { grp: "x", done: true }), entry("b", { grp: "x" }), entry("c")] }),
      goal("Zoos", 1, { auto: true, kind: "collect", count: 1, target: 10, entries: [entry("z", { done: true, place: "p1" })] }),
    ],
  };
  const add = { type: "entry.add", item: "Zoos", done_on: "2026-12-28" } as const;
  const [park, zoos] = view(state, [
    { id: "1", type: "entry.set", uid: "b", done_on: "2026-12-28" }, // its group counts already
    { id: "2", ...add, uid: "y", name: "Basel", place: "p2" },
    { id: "3", ...add, uid: "w", name: "Again", place: "p1" },
    { id: "4", ...add, uid: "v", name: "Frei", place: null },
    { id: "5", type: "entry.set", uid: "v", done_on: "2026-12-01", name: "Freier" },
    { id: "6", type: "entry.delete", uid: "z" },
    { id: "7", type: "entry.set", uid: "gone", done_on: null },
  ]).groups[0].open;
  assert.equal(park.count, 1);
  assert.deepEqual([zoos.count, zoos.entries!.map((e) => `${e.name} ${e.done_on}`)], [2, ["Basel 2026-12-28", "Freier 2026-12-01"]]);
  assert.equal(state.items[0].entries![1].done, false); // the PC's stay as they are
  assert.deepEqual(byGroup(park.entries!).map(([g, l]) => `${g}:${l.length}`), ["x:2", ":1"]);
});
test("searches goals and places", () => {
  assert.ok(has("zuri zoo", "Zoo", null, "Zürich") && !has("zoo bern", "Zoo Zürich") && has("", "x"));
  const list: Place[] = [["1", "Kinderzoo Basel", "CH", "Basel", 0], ["2", "Zoo Basel", "CH", "Basel", 2], ["3", "Zoo Zürich", "CH", "Zürich", 2]];
  assert.deepEqual(findPlaces(list, "basel").map((p) => p[0]), ["2", "1"]);
  assert.deepEqual([findPlaces(list, "b"), country("CH"), country(null)], [[], "Schweiz", ""]);
});
