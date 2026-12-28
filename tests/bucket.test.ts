import assert from "node:assert/strict";
import { test } from "node:test";
import { view, type Goal, type State } from "../src/bucket/logic.ts";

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
