import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import { Dialog } from "../core/Dialog.tsx";
import { newId } from "../core/store.ts";
import { Photos } from "./Photos.tsx";
import { plan, sport } from "./area.ts";
import { addDays, entryLabel, iso, line, longDay, MEALS, number, parseDuration, parseNumber, shortDay, view, type DayView, type Entry, type Goal, type HabitDay, type Kind, type Target } from "./logic.ts";

const DAYS = [
  { off: -1, name: "Gestern" },
  { off: 0, name: "Heute" },
  { off: 1, name: "Morgen" },
];
const FREQS = [
  { id: "day", name: "Täglich" },
  { id: "week", name: "Wöchentlich" },
  { id: "month", name: "Monatlich" },
] as const;

/** Yesterday, today or tomorrow: habits, goals, food, sport and the small daily notes. Tomorrow is
 * for planning, so it only has the goals. */
export function Today() {
  useSyncExternalStore(plan.subscribe, plan.snapshot);
  useSyncExternalStore(sport.subscribe, sport.snapshot);
  const today = useToday();
  const [off, setOff] = useState(0);
  const [report, setReport] = useState(false);
  useEffect(() => setOff(0), [today]);
  const day = addDays(today, off);
  const v = view(plan.state, plan.pending, sport.state, sport.pending, day, today);
  const goals = (level: Goal["level"]) => v.goals.filter((g) => g.level === level);

  return (
    <main>
      <div className="days" role="group" aria-label="Tag">
        {DAYS.map((d) => (
          <button key={d.off} aria-pressed={off === d.off} onClick={() => setOff(d.off)}>
            {d.name}
            <small>{shortDay(addDays(today, d.off))}</small>
          </button>
        ))}
      </div>
      {!plan.state && <p className="empty">Dein Plan erscheint hier nach dem ersten Abgleich mit dem PC.</p>}
      {plan.state && !v.known && <p className="notice flat">Der PC war länger aus: Gewohnheiten und Ziele für diesen Tag fehlen noch. Was du hier aufschreibst, kommt trotzdem an.</p>}
      {/* a new day gets new fields */}
      <div key={day}>
        {off <= 0 && <Habits habits={v.habits} day={day} />}
        <section>
          <h2>Tagesziele</h2>
          <Goals goals={goals("day")} day={day} editable />
          <AddGoal day={day} />
        </section>
        {off <= 0 && (
          <>
            <section className="fields">
              <h2>Essen</h2>
              {MEALS.map((m) => (
                <div key={m.id} className="meal">
                  <TextField
                    label={m.name + (plan.state?.days[day]?.photos.includes(m.id) ? " (mit Foto auf dem PC)" : "")}
                    value={v.written.meals[m.id] ?? ""}
                    onSave={(text) => plan.add({ id: newId(), type: "meal.set", date: day, meal: m.id, text })}
                  />
                  <Photos day={day} meal={m.id} name={m.name} waiting={v.written.waiting.filter((c) => c.meal === m.id)} />
                </div>
              ))}
            </section>
            <Sport entries={v.sport} day={day} />
            <section className="fields">
              <h2>Gedanken</h2>
              <Sentences label="Entscheidung" kind="decision" texts={v.written.decision} day={day} />
              <Sentences label="Etwas Positives" kind="positive" texts={v.written.positive} day={day} />
            </section>
            <WeightCard kg={v.written.weight} day={day} />
          </>
        )}
        <Folded name="Wochenziele" goals={goals("week")} day={day} />
        <Folded name="Monatsziele" goals={goals("month")} day={day} />
        {off <= 0 && <Targets targets={v.targets} day={day} />}
        {off <= 0 && (
          <button className="finish" onClick={() => setReport(true)}>
            Tagesbericht für einen Screenshot
          </button>
        )}
      </div>
      {report && <Report v={v} day={day} onClose={() => setReport(false)} />}
    </main>
  );
}

/** Today's date, also when the app stays open past midnight. */
function useToday(): string {
  const [today, setToday] = useState(() => iso(new Date()));
  useEffect(() => {
    const look = () => setToday(iso(new Date()));
    const timer = setInterval(look, 20000);
    document.addEventListener("visibilitychange", look);
    return () => {
      clearInterval(timer);
      document.removeEventListener("visibilitychange", look);
    };
  }, []);
  return today;
}

/** On the phone a long press asks for the context menu. */
const longPress = (f: () => void) => (e: MouseEvent) => {
  e.preventDefault();
  f();
};

// ---------------------------------------------------------------- habits

function Habits({ habits, day }: { habits: HabitDay[]; day: string }) {
  const kept = habits.filter((h) => !h.on && h.got >= h.need);
  const due = habits.filter((h) => !kept.includes(h));
  return (
    <section>
      <h2>Gewohnheiten</h2>
      {habits.length === 0 && <p className="empty">Keine Gewohnheiten für diesen Tag.</p>}
      {FREQS.map((f) => {
        const own = due.filter((h) => h.freq === f.id);
        return (
          own.length > 0 && (
            <div key={f.id}>
              <h3>{f.name}</h3>
              <HabitList habits={own} day={day} />
            </div>
          )
        );
      })}
      {kept.length > 0 && (
        <details>
          <summary>{kept.length} schon erreicht</summary>
          <HabitList habits={kept} day={day} />
        </details>
      )}
    </section>
  );
}

function HabitList({ habits, day }: { habits: HabitDay[]; day: string }) {
  return (
    <ul className="plain">
      {habits.map((h) => (
        <li key={h.uid}>
          <button role="checkbox" aria-checked={h.on} disabled={h.auto} onClick={() => plan.add({ id: newId(), type: "habit.tick", uid: h.uid, date: day, on: !h.on })}>
            <span className="box" aria-hidden="true" />
            <span className="name">
              {h.title}
              {h.freq !== "day" && (
                <small>
                  {h.got} von {h.need}
                </small>
              )}
              {h.auto && <em>{h.waiting ? "bis jetzt keine, zählt am Ende des Tages" : "hakt sich selbst ab"}</em>}
            </span>
          </button>
        </li>
      ))}
    </ul>
  );
}

// ---------------------------------------------------------------- goals and targets

function Goals({ goals, day, editable }: { goals: Goal[]; day: string; editable?: boolean }) {
  const [editing, setEditing] = useState<Goal | null>(null);
  if (!goals.length) return null;
  return (
    <>
      <ul>
        {goals.map((g) => (
          <li key={g.uid}>
            <button
              role="checkbox"
              aria-checked={g.done_on !== null}
              disabled={g.auto}
              onClick={() => plan.add({ id: newId(), type: "goal.done", uid: g.uid, done_on: g.done_on ? null : day })}
              onContextMenu={editable ? longPress(() => setEditing(g)) : undefined}
            >
              <span className="box" aria-hidden="true" />
              <span className="name">{g.title}</span>
            </button>
          </li>
        ))}
      </ul>
      {editing && <EditGoal goal={editing} onClose={() => setEditing(null)} />}
    </>
  );
}

function AddGoal({ day }: { day: string }) {
  const [text, setText] = useState("");
  return (
    <form
      className="add"
      onSubmit={(e) => {
        e.preventDefault();
        if (!line(text)) return;
        plan.add({ id: newId(), type: "goal.add", uid: newId(), date: day, title: line(text) });
        setText("");
      }}
    >
      <input value={text} onChange={(e) => setText(e.target.value)} placeholder="Neues Ziel" aria-label="Neues Tagesziel" autoComplete="off" enterKeyHint="done" maxLength={200} />
      <button className="primary" disabled={!line(text)} aria-label="Hinzufügen">
        +
      </button>
    </form>
  );
}

function EditGoal({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const [text, setText] = useState(goal.title);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (line(text) !== goal.title) plan.add({ id: newId(), type: "goal.set", uid: goal.uid, title: line(text) });
    onClose();
  }
  return (
    <Dialog title="Tagesziel ändern" onClose={onClose}>
      <form onSubmit={submit}>
        <label>
          Text
          <input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" maxLength={200} />
        </label>
        <div className="buttons">
          <button
            type="button"
            className="danger"
            onClick={() => {
              plan.add({ id: newId(), type: "goal.delete", uid: goal.uid });
              onClose();
            }}
          >
            Löschen
          </button>
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!line(text)}>
            Speichern
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function Folded({ name, goals, day }: { name: string; goals: Goal[]; day: string }) {
  if (!goals.length) return null;
  return (
    <details className="card">
      <summary>
        {name}
        <small>
          {goals.filter((g) => g.done_on).length} von {goals.length}
        </small>
      </summary>
      <Goals goals={goals} day={day} />
    </details>
  );
}

function Targets({ targets, day }: { targets: Target[]; day: string }) {
  const [adding, setAdding] = useState<Target | null>(null);
  if (!targets.length) return null;
  const step = (t: Target, amount: number) => plan.add({ id: newId(), type: "target.step", uid: t.uid, date: day, amount });
  return (
    <details className="card">
      <summary>
        Zielwerte
        <small>
          {targets.filter((t) => t.progress >= t.target).length} von {targets.length}
        </small>
      </summary>
      <ul className="rows">
        {targets.map((t) => (
          <li key={t.uid}>
            <span className="name">
              {t.title}
              <em>
                {number(t.progress)} von {number(t.target)} {t.unit}
              </em>
            </span>
            {!t.auto && (
              <button onClick={() => step(t, 1)} onContextMenu={longPress(() => setAdding(t))} aria-label={`${t.title}: 1 dazu`}>
                +1
              </button>
            )}
          </li>
        ))}
      </ul>
      {targets.some((t) => !t.auto) && <p className="hint">Lange auf +1 drücken für eine andere Zahl.</p>}
      {adding && <AddAmount target={adding} onAdd={(n) => step(adding, n)} onClose={() => setAdding(null)} />}
    </details>
  );
}

function AddAmount({ target, onAdd, onClose }: { target: Target; onAdd: (n: number) => void; onClose: () => void }) {
  const [text, setText] = useState("");
  const n = parseNumber(text);
  return (
    <Dialog title={target.title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          if (n) onAdd(n);
          onClose();
        }}
      >
        <label>
          Dazuzählen (mit Minus abziehen)
          <input value={text} onChange={(e) => setText(e.target.value)} autoFocus autoComplete="off" placeholder="z. B. 5 oder -1" />
        </label>
        {n === undefined && <p className="error">Das ist keine Zahl.</p>}
        <div className="buttons">
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!n}>
            Speichern
          </button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- what you write down

/** Saves f() when the field is left, the app goes to the background or the page changes. */
function useSaveOnLeave(f: () => void) {
  const now = useRef(f);
  now.current = f;
  useEffect(() => {
    const hidden = () => document.visibilityState === "hidden" && now.current();
    document.addEventListener("visibilitychange", hidden);
    return () => {
      document.removeEventListener("visibilitychange", hidden);
      now.current();
    };
  }, []);
}

function TextField({ label, value, placeholder, onSave }: { label: string; value: string; placeholder?: string; onSave: (text: string) => void }) {
  const [typed, setTyped] = useState<string | null>(null); // null: nothing changed here
  const draft = useRef<string | null>(null);
  function type(text: string | null) {
    draft.current = text;
    setTyped(text);
  }
  function save() {
    const text = draft.current;
    if (text === null) return;
    type(null);
    if (line(text) !== value) onSave(line(text));
  }
  useSaveOnLeave(save);
  return (
    <label>
      {label}
      <textarea
        rows={1}
        value={typed ?? value}
        placeholder={placeholder}
        onChange={(e) => type(e.target.value)}
        onBlur={save}
        onKeyDown={(e) => {
          if (e.key !== "Enter") return;
          e.preventDefault();
          e.currentTarget.blur();
        }}
        enterKeyHint="done"
        maxLength={500}
      />
    </label>
  );
}

/** Usually one a day; more from the PC get a field each. */
function Sentences({ label, kind, texts, day }: { label: string; kind: Kind; texts: string[]; day: string }) {
  const save = (old: string | null) => (text: string) => plan.add({ id: newId(), type: "journal.set", date: day, kind, old, text });
  if (!texts.length) return <TextField key="new" label={label} value="" placeholder="Ein Satz" onSave={save(null)} />;
  return texts.map((t, i) => <TextField key={i} label={i ? `${label} ${i + 1}` : label} value={t} onSave={save(t)} />);
}

function WeightCard({ kg, day }: { kg: number | null; day: string }) {
  const [typed, setTyped] = useState<string | null>(null);
  const draft = useRef<string | null>(null);
  const n = typed === null ? kg : parseNumber(typed);
  const good = n === null || (n !== undefined && n > 0 && n < 1000);
  function type(text: string | null) {
    draft.current = text;
    setTyped(text);
  }
  function save() {
    if (draft.current === null) return;
    const now = parseNumber(draft.current);
    if (now === undefined || (now !== null && (now <= 0 || now >= 1000))) return; // stays, with the hint
    type(null);
    const rounded = now === null ? null : Math.round(now * 10) / 10;
    if (rounded !== kg) plan.add({ id: newId(), type: "weight.set", date: day, kg: rounded });
  }
  useSaveOnLeave(save);
  return (
    <section className="fields">
      <h2>Gewicht</h2>
      <label>
        Kilogramm
        <input inputMode="decimal" value={typed ?? (kg === null ? "" : String(kg))} onChange={(e) => type(e.target.value)} onBlur={save} onKeyDown={(e) => e.key === "Enter" && e.currentTarget.blur()} autoComplete="off" enterKeyHint="done" />
      </label>
      {!good && <p className="error">Gib eine Zahl ein, z. B. 80,5.</p>}
    </section>
  );
}

// ---------------------------------------------------------------- sport

const exerciseName = (id: number) => sport.state?.exercises.find((x) => x.id === id)?.name ?? "Sport";

function Sport({ entries, day }: { entries: Entry[]; day: string }) {
  const [adding, setAdding] = useState(false);
  return (
    <section>
      <h2>Sport</h2>
      <ul className="rows">
        {entries.map((e, i) => (
          <li key={i}>
            <span className="name">
              {exerciseName(e.exercise)}
              <em>{entryLabel(e)}</em>
            </span>
          </li>
        ))}
      </ul>
      {sport.state ? (
        <button className="finish" onClick={() => setAdding(true)}>
          + Sport eintragen
        </button>
      ) : (
        <p className="empty">Sport kannst du nach dem ersten Abgleich mit dem PC eintragen.</p>
      )}
      {adding && <AddSport day={day} onClose={() => setAdding(false)} />}
    </section>
  );
}

/** The PC's quick form: date, exercise, place, duration and notes. */
function AddSport({ day, onClose }: { day: string; onClose: () => void }) {
  const exercises = sport.state?.exercises ?? [];
  const [date, setDate] = useState(day);
  const [id, setId] = useState("");
  const [duration, setDuration] = useState("");
  const [place, setPlace] = useState("");
  const [notes, setNotes] = useState("");
  const exercise = exercises.find((x) => String(x.id) === id);
  const min = parseDuration(duration);
  const twice = exercise?.gym && [...(sport.state?.entries ?? []), ...sport.pending].some((e) => e.date === date && e.exercise === exercise.id);
  const typed = place.trim().toLowerCase();
  const places = (exercise?.places ?? []).filter((p) => p.toLowerCase() !== typed && p.toLowerCase().includes(typed)).slice(0, 4);
  const options = (main: boolean) => exercises.filter((x) => Boolean(x.main) === main).map((x) => <option key={x.id} value={x.id} children={x.name} />);
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!exercise || !date || min === undefined || twice) return;
    sport.add({ id: newId(), type: "entry.add", date, exercise: exercise.id, duration: min, place: line(place), notes: notes.trim() });
    onClose();
  }
  return (
    <Dialog title="Sport eintragen" onClose={onClose}>
      <form onSubmit={submit}>
        <label>
          Sportart
          <select value={id} onChange={(e) => setId(e.target.value)}>
            <option value="" disabled>
              Wählen …
            </option>
            <optgroup label="Haupt-Sportarten">{options(true)}</optgroup>
            <optgroup label="Andere">{options(false)}</optgroup>
          </select>
        </label>
        <div className="two">
          <label>
            Datum
            <input type="date" value={date} onChange={(e) => setDate(e.target.value)} />
          </label>
          <label>
            Dauer
            <input value={duration} onChange={(e) => setDuration(e.target.value)} placeholder="45 oder 1:30" autoComplete="off" />
          </label>
        </div>
        <label>
          Ort
          <input value={place} onChange={(e) => setPlace(e.target.value)} placeholder="optional" autoComplete="off" maxLength={200} />
        </label>
        {places.length > 0 && (
          <div className="found">
            {places.map((p) => (
              <button key={p} type="button" onClick={() => setPlace(p)}>
                {p}
              </button>
            ))}
          </div>
        )}
        <label>
          Notizen
          <input value={notes} onChange={(e) => setNotes(e.target.value)} placeholder="optional" autoComplete="off" maxLength={2000} />
        </label>
        {min === undefined && <p className="error">Dauer: Minuten (45) oder Stunden:Minuten (1:30).</p>}
        {twice && <p className="error">{exercise.name} ist an diesem Tag schon eingetragen.</p>}
        <div className="buttons">
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!exercise || !date || min === undefined || twice}>
            Speichern
          </button>
        </div>
      </form>
    </Dialog>
  );
}

// ---------------------------------------------------------------- the daily report

/** Habits, food and sport on one screen, to send as a screenshot. */
function Report({ v, day, onClose }: { v: DayView; day: string; onClose: () => void }) {
  const ref = useRef<HTMLDialogElement>(null);
  useEffect(() => ref.current?.showModal(), []);
  return (
    <dialog ref={ref} className="report" onClose={onClose} onClick={() => ref.current?.close()} aria-label="Tagesbericht">
      <h2>{longDay(day)}</h2>
      <h3>Gewohnheiten</h3>
      {FREQS.map((f) => {
        const own = v.habits.filter((h) => h.freq === f.id);
        return (
          own.length > 0 && (
            <div key={f.id} className="group">
              <h4>{f.name}</h4>
              <ul className="marks">
                {own.map((h) => (
                  <li key={h.uid} className={h.on || h.got >= h.need ? "yes" : ""}>
                    <b>{h.on || h.got >= h.need ? "✓" : h.waiting ? "○" : "–"}</b>
                    <span>
                      {h.title}
                      {h.freq !== "day" && ` (${h.got}/${h.need})`}
                      {h.waiting && " (bis jetzt)"}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )
        );
      })}
      <h3>Essen</h3>
      <dl>
        {MEALS.map((m) => (
          <div key={m.id}>
            <dt>{m.name}</dt>
            <dd>{v.written.meals[m.id] ?? (v.written.photos.includes(m.id) ? "Foto" : "–")}</dd>
          </div>
        ))}
      </dl>
      <h3>Sport</h3>
      {v.sport.length === 0 && <p>–</p>}
      {v.sport.map((e, i) => (
        <p key={i}>{[exerciseName(e.exercise), entryLabel(e)].filter(Boolean).join(" · ")}</p>
      ))}
    </dialog>
  );
}
