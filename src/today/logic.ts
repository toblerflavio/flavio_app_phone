/** One day of the plan with sport, as the phone shows it. The PC's side: backend/modules/yearplan/phone.py
 * and backend/modules/exercise/phone.py. The PC sends weeks ahead, so each day is worked out here. */
import type { Applied, Change } from "../core/area.ts";

export const MEALS = [
  { id: "morning", name: "Morgen" },
  { id: "noon", name: "Mittag" },
  { id: "evening", name: "Abend" },
  { id: "snacks", name: "Snacks" },
] as const;
export type Meal = (typeof MEALS)[number]["id"];
export type Kind = "decision" | "positive";

interface Span {
  start: string; // yyyy-mm-dd
  end: string;
}
export interface Period extends Span {
  need: number; // on how many of its days
  each: boolean; // every day in it is a period of its own
}
export interface Habit {
  uid: string;
  title: string;
  source: string | null; // ticks itself: decision, positive, no_snacks, weight or an exercise
  exercises: number[]; // the exercises that tick it
  periods: Period[];
  done: string[]; // days
}
export interface Goal extends Span {
  uid: string;
  title: string;
  level: "day" | "week" | "month";
  done_on: string | null;
  auto: boolean;
}
export interface Target extends Span {
  uid: string;
  title: string;
  level: "week" | "month" | "year";
  target: number;
  unit: string | null;
  progress: number;
  auto: boolean;
  exercises: number[];
}
export interface Day {
  meals: Partial<Record<Meal, string>>;
  photos: Meal[]; // the meals with photos
  decision: string[];
  positive: string[];
  weight: number | null;
}
export interface Written extends Day {
  waiting: PhotoChange[]; // photos the PC doesn't have yet
}
export interface PlanState extends Applied {
  from: string;
  to: string;
  habits: Habit[];
  goals: Goal[];
  targets: Target[];
  days: Record<string, Day>;
}
export type PhotoChange = Change & { type: "meal.photo"; date: string; meal: Meal; photo: string };
export type PlanChange =
  | PhotoChange
  | (Change &
  (
    | { type: "meal.photo.delete"; uid: string }
    | { type: "habit.tick"; uid: string; date: string; on: boolean }
    | { type: "goal.add"; uid: string; date: string; title: string }
    | { type: "goal.set"; uid: string; title: string }
    | { type: "goal.done"; uid: string; done_on: string | null }
    | { type: "goal.delete"; uid: string }
    | { type: "target.step"; uid: string; date: string; amount: number }
    | { type: "meal.set"; date: string; meal: Meal; text: string }
    | { type: "journal.set"; date: string; kind: Kind; old: string | null; text: string }
    | { type: "weight.set"; date: string; kg: number | null }
  ));

export interface Exercise {
  id: number;
  name: string;
  main: number; // 0: one of the others
  gym: boolean; // once a day at most
  places: string[]; // most used first
}
export interface Entry {
  date: string;
  exercise: number;
  duration: number | null; // minutes
  distance: number | null; // metres
  place: string | null;
}
export interface SportState extends Applied {
  exercises: Exercise[];
  entries: Entry[];
}
export type SportChange = Change & { type: "entry.add"; date: string; exercise: number; duration: number | null; place: string; notes: string };

export interface HabitDay {
  uid: string;
  title: string;
  auto: boolean;
  freq: "day" | "week" | "month";
  on: boolean; // done on this day
  got: number;
  need: number;
  waiting: boolean; // no snacks so far, but the day isn't over
}
export interface DayView {
  known: boolean; // false: the PC hasn't sent this day
  habits: HabitDay[];
  goals: Goal[]; // the day's, the week's and the month's
  targets: Target[];
  written: Written;
  sport: Entry[];
}

export const line = (text: string) => text.split(/\s+/).filter(Boolean).join(" ");

// ---------------------------------------------------------------- days

const at = (d: string) => new Date(`${d}T12:00:00`);
export const iso = (x: Date) => `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, "0")}-${String(x.getDate()).padStart(2, "0")}`;
export function addDays(d: string, n: number): string {
  const x = at(d);
  x.setDate(x.getDate() + n);
  return iso(x);
}
function daysOf(p: Span): string[] {
  const out = [];
  for (let d = p.start; d <= p.end; d = addDays(d, 1)) out.push(d);
  return out;
}
const covers = (p: Span, d: string) => p.start <= d && d <= p.end;
const length = (p: Period) => (p.each ? 0 : at(p.end).getTime() - at(p.start).getTime());
export const longDay = (d: string) => new Intl.DateTimeFormat("de-CH", { weekday: "long", day: "numeric", month: "long" }).format(at(d));
export const shortDay = (d: string) => new Intl.DateTimeFormat("de-CH", { weekday: "short", day: "numeric", month: "numeric" }).format(at(d));

// ---------------------------------------------------------------- a day with the changes made here

function written(state: PlanState | null, pending: PlanChange[], date: string): Written {
  const old = state?.days[date];
  const day: Written = { meals: { ...old?.meals }, photos: [...(old?.photos ?? [])], waiting: [], decision: [...(old?.decision ?? [])], positive: [...(old?.positive ?? [])], weight: old?.weight ?? null };
  for (const c of pending) {
    if (!("date" in c) || c.date !== date) continue;
    if (c.type === "meal.set") {
      if (c.text) day.meals[c.meal] = c.text;
      else delete day.meals[c.meal];
    } else if (c.type === "meal.photo") {
      day.waiting.push(c);
      if (!day.photos.includes(c.meal)) day.photos.push(c.meal);
    } else if (c.type === "weight.set") day.weight = c.kg;
    else if (c.type === "journal.set") {
      const texts = day[c.kind];
      const i = c.old === null ? -1 : texts.indexOf(c.old);
      if (i >= 0) texts.splice(i, 1, ...(c.text ? [c.text] : []));
      else if (c.text && !texts.includes(c.text)) texts.push(c.text);
    }
  }
  return day;
}

export function view(state: PlanState | null, pending: PlanChange[], sport: SportState | null, added: SportChange[], date: string, today: string): DayView {
  const entries: Entry[] = [...(sport?.entries ?? []), ...added.map((c) => ({ date: c.date, exercise: c.exercise, duration: c.duration, distance: null, place: c.place || null }))];

  function isDone(h: Habit, d: string): boolean {
    const known = h.done.includes(d);
    if (!h.source) {
      const last = pending.findLast((c) => c.type === "habit.tick" && c.uid === h.uid && c.date === d);
      return last?.type === "habit.tick" ? last.on : known;
    }
    if (h.source === "weight") {
      const last = pending.findLast((c) => c.type === "weight.set" && c.date === d);
      return last?.type === "weight.set" ? last.kg !== null : known;
    }
    if (h.exercises.length) return known || entries.some((e) => e.date === d && h.exercises.includes(e.exercise));
    if (!state || d < state.from) return known;
    if (h.source === "decision" || h.source === "positive") return written(state, pending, d)[h.source].length > 0;
    if (h.source === "no_snacks") return d < today && noSnacks(d);
    return known;
  }
  function noSnacks(d: string): boolean {
    const day = written(state, pending, d);
    return !day.meals.snacks && !day.photos.includes("snacks");
  }

  const habits: HabitDay[] = [];
  for (const h of state?.habits ?? []) {
    const p = h.periods.filter((x) => covers(x, date)).sort((a, b) => length(a) - length(b))[0];
    if (!p) continue;
    const on = isDone(h, date);
    const got = p.each ? Number(on) : daysOf(p).filter((d) => isDone(h, d)).length;
    const freq = p.each ? "day" : length(p) < 8 * 86400000 ? "week" : "month";
    habits.push({ uid: h.uid, title: h.title, auto: h.source !== null, freq, on, got, need: p.need, waiting: h.source === "no_snacks" && date === today && noSnacks(date) });
  }

  let goals = state?.goals.map((g) => ({ ...g })) ?? [];
  const targets = (state?.targets ?? []).map((t) => ({
    ...t,
    progress: t.progress + (t.exercises.length ? added.filter((c) => covers(t, c.date) && t.exercises.includes(c.exercise)).length : 0),
  }));
  for (const c of pending) {
    if (c.type === "goal.add") {
      if (!goals.some((g) => g.uid === c.uid)) goals.push({ uid: c.uid, title: c.title, level: "day", start: c.date, end: c.date, done_on: null, auto: false });
    } else if (c.type === "goal.delete") goals = goals.filter((g) => g.uid !== c.uid);
    else if (c.type === "goal.set" || c.type === "goal.done") {
      const g = goals.find((x) => x.uid === c.uid);
      if (g && c.type === "goal.set") g.title = c.title;
      else if (g && c.type === "goal.done") g.done_on = c.done_on;
    } else if (c.type === "target.step") {
      const t = targets.find((x) => x.uid === c.uid);
      if (t) t.progress += c.amount;
    }
  }
  return {
    known: state !== null && state.from <= date && date <= state.to,
    habits,
    goals: goals.filter((g) => covers(g, date)),
    targets: targets.filter((t) => covers(t, date)),
    written: written(state, pending, date),
    sport: entries.filter((e) => e.date === date),
  };
}

// ---------------------------------------------------------------- what is typed

/** "45" or "1:30" in minutes; null for empty, undefined when it can't be read */
export function parseDuration(text: string): number | null | undefined {
  const t = text.trim();
  if (!t) return null;
  const m = /^(?:(\d{1,2})[:.])?(\d{1,4})$/.exec(t);
  if (!m || (m[1] && (m[2].length !== 2 || Number(m[2]) > 59))) return undefined;
  const min = Number(m[1] ?? 0) * 60 + Number(m[2]);
  return min >= 1 && min <= 24 * 60 ? min : undefined;
}
/** A number as typed ("80,5"); null for empty, undefined when it can't be read */
export function parseNumber(text: string): number | null | undefined {
  const t = text.trim().replace(",", ".");
  if (!t) return null;
  return /^-?\d{1,6}(\.\d{1,2})?$/.test(t) ? Number(t) : undefined;
}
export const number = (n: number) => new Intl.NumberFormat("de-CH", { maximumFractionDigits: 2 }).format(n);

export function entryLabel(e: Entry): string {
  const d = e.duration;
  const time = d === null ? "" : d < 60 ? `${d} min` : `${Math.floor(d / 60)}:${String(d % 60).padStart(2, "0")} h`;
  return [time, e.distance ? `${(e.distance / 1000).toFixed(1)} km` : "", e.place ?? ""].filter(Boolean).join(" · ");
}
