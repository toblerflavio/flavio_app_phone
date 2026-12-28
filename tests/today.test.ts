import assert from "node:assert/strict";
import { test } from "node:test";
import { addDays, entryLabel, parseDuration, parseNumber, view, type Habit, type PlanChange, type PlanState, type SportChange, type SportState } from "../src/today/logic.ts";

const YESTERDAY = "2026-12-29";
const TODAY = "2026-12-30"; // a Wednesday: the next week starts on 31.12. and belongs to 2027
const habit = (uid: string, x: Partial<Habit> = {}): Habit => ({ uid, title: uid, source: null, exercises: [], periods: [{ start: YESTERDAY, end: "2026-12-31", need: 1, each: true }], done: [], ...x });
const STATE: PlanState = {
  applied: [],
  from: YESTERDAY,
  to: "2027-01-30",
  habits: [
    habit("read", { done: [YESTERDAY] }),
    habit("read27", { periods: [{ start: "2027-01-01", end: "2027-01-30", need: 1, each: true }] }),
    habit("clean", { periods: [{ start: "2026-12-24", end: TODAY, need: 2, each: false }], done: ["2026-12-25"] }),
    habit("clean27", { periods: [{ start: "2026-12-31", end: "2027-01-06", need: 2, each: false }] }),
    habit("bills", { periods: [{ start: "2026-12-01", end: "2026-12-31", need: 1, each: false }], done: ["2026-12-03"] }),
    habit("snacks", { source: "no_snacks" }),
    habit("decision", { source: "decision" }),
    habit("weigh", { source: "weight" }),
    habit("gym", { source: "gym", exercises: [3], periods: [{ start: "2026-12-24", end: TODAY, need: 2, each: false }], done: ["2026-12-26"] }),
  ],
  goals: [
    { uid: "g", title: "Post", level: "day", start: TODAY, end: TODAY, done_on: null, auto: false },
    { uid: "w", title: "Keller", level: "week", start: "2026-12-24", end: TODAY, done_on: null, auto: false },
  ],
  targets: [
    { uid: "t", title: "Bücher", level: "year", start: "2026-01-01", end: "2026-12-31", target: 12, unit: null, progress: 3, auto: false, exercises: [] },
    { uid: "s", title: "Training", level: "year", start: "2026-01-01", end: "2026-12-31", target: 50, unit: null, progress: 40, auto: true, exercises: [3] },
  ],
  days: { [YESTERDAY]: { meals: { noon: "Suppe" }, photos: [], decision: ["Kino"], positive: [], weight: 80 } },
};
const SPORT: SportState = { applied: [], exercises: [], entries: [{ date: YESTERDAY, exercise: 1, duration: 30, distance: null, place: null }] };
const see = (day: string, changes: object[] = [], sport: object[] = [], today = TODAY) =>
  view(STATE, changes.map((c, i) => ({ id: `${i}`, ...c })) as PlanChange[], SPORT, sport.map((c, i) => ({ id: `${i}`, type: "entry.add", duration: null, place: "", notes: "", ...c })) as SportChange[], day, today);
const marks = (v: ReturnType<typeof view>) => v.habits.map((h) => `${h.uid} ${h.on ? "x" : "-"}${h.got}/${h.need}`);

test("a day as the PC sent it", () => {
  assert.deepEqual(marks(see(TODAY)), ["read -0/1", "clean -1/2", "bills -1/1", "snacks -0/1", "decision -0/1", "weigh -0/1", "gym -1/2"]);
  assert.deepEqual(marks(see(YESTERDAY)), ["read x1/1", "clean -1/2", "bills -1/1", "snacks x1/1", "decision x1/1", "weigh -0/1", "gym -1/2"]);
  assert.deepEqual(see(TODAY).habits.map((h) => h.freq).slice(0, 3), ["day", "week", "month"]);
  assert.equal(see(TODAY).habits.find((h) => h.uid === "snacks")?.waiting, true);
  assert.deepEqual(see(YESTERDAY).sport.length, 1);
});
test("goes on over New Year while the PC is off", () => {
  assert.deepEqual(marks(see("2026-12-31", [], [], "2026-12-31")), ["read -0/1", "clean27 -0/2", "bills -1/1", "snacks -0/1", "decision -0/1", "weigh -0/1"]);
  assert.deepEqual(marks(see("2027-01-02", [], [], "2027-01-02")), ["read27 -0/1", "clean27 -0/2"]);
  assert.equal(see("2027-01-30").known, true);
  assert.equal(see("2027-01-31").known, false);
  assert.equal(marks(see(TODAY, [], [], "2026-12-31"))[3], "snacks x1/1"); // over by then
});
test("what was changed here counts at once", () => {
  const v = see(TODAY, [
    { type: "habit.tick", uid: "read", date: TODAY, on: true },
    { type: "habit.tick", uid: "clean", date: TODAY, on: true },
    { type: "habit.tick", uid: "bills", date: TODAY, on: true },
    { type: "habit.tick", uid: "bills", date: TODAY, on: false },
    { type: "meal.set", date: TODAY, meal: "snacks", text: "Schoggi" },
    { type: "journal.set", date: TODAY, kind: "decision", old: null, text: "A" },
    { type: "journal.set", date: TODAY, kind: "decision", old: "A", text: "B" },
    { type: "weight.set", date: TODAY, kg: 79.5 },
    { type: "goal.done", uid: "g", done_on: TODAY },
    { type: "goal.add", uid: "n", date: TODAY, title: "Neu" },
    { type: "goal.set", uid: "n", title: "Neuer" },
    { type: "goal.delete", uid: "w" },
    { type: "target.step", uid: "t", date: TODAY, amount: 2 },
  ], [{ date: TODAY, exercise: 3 }]);
  assert.deepEqual(marks(v), ["read x1/1", "clean x2/2", "bills -1/1", "snacks -0/1", "decision x1/1", "weigh x1/1", "gym x2/2"]);
  assert.equal(v.habits[3].waiting, false);
  assert.deepEqual(v.goals.map((g) => [g.title, g.done_on]), [["Post", TODAY], ["Neuer", null]]);
  assert.deepEqual(v.targets.map((t) => t.progress), [5, 41]);
  assert.deepEqual(v.written, { meals: { snacks: "Schoggi" }, photos: [], decision: ["B"], positive: [], waiting: [], weight: 79.5 });
  assert.equal(v.sport.length, 1);
  assert.deepEqual(STATE.goals[0].done_on, null); // the PC's state stays as it is
});
test("clearing takes the tick away again", () => {
  const v = see(YESTERDAY, [{ type: "journal.set", date: YESTERDAY, kind: "decision", old: "Kino", text: "" }, { type: "meal.set", date: YESTERDAY, meal: "noon", text: "" }, { type: "weight.set", date: YESTERDAY, kg: null }]);
  assert.deepEqual(v.written, { meals: {}, photos: [], decision: [], positive: [], waiting: [], weight: null });
  assert.equal(marks(v)[4], "decision -0/1");
});
test("works before the first exchange", () => {
  const v = view(null, [{ id: "1", type: "meal.set", date: TODAY, meal: "noon", text: "Brot" }], null, [], TODAY, TODAY);
  assert.deepEqual([v.known, v.habits, v.written.meals], [false, [], { noon: "Brot" }]);
});
test("reads what is typed", () => {
  assert.deepEqual(["", "45", "1:30", "1.05", "1:7", "1:75", "x", "0"].map(parseDuration), [null, 45, 90, 65, undefined, undefined, undefined, undefined]);
  assert.deepEqual(["", "80,5", "-1", "8o"].map(parseNumber), [null, 80.5, -1, undefined]);
  assert.equal(entryLabel({ date: TODAY, exercise: 1, duration: 65, distance: 5400, place: "Wald" }), "1:05 h · 5.4 km · Wald");
  assert.equal(addDays("2026-12-31", 1), "2027-01-01");
});

test("photos the PC doesn't have yet count too", () => {
  const v = see(TODAY, [{ type: "meal.photo", date: TODAY, meal: "snacks", photo: "p1" }, { type: "meal.photo", date: TODAY, meal: "snacks", photo: "p2" }]);
  assert.deepEqual(v.written.photos, ["snacks"]);
  assert.deepEqual(v.written.waiting.map((c) => c.photo), ["p1", "p2"]);
  assert.equal(v.habits.find((h) => h.uid === "snacks")?.waiting, false);
  assert.deepEqual(see(YESTERDAY).written.waiting, []);
});
