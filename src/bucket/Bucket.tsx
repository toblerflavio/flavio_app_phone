import { useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import { Dialog } from "../core/Dialog.tsx";
import { load, newId, save } from "../core/store.ts";
import { has } from "../core/text.ts";
import { iso } from "../today/logic.ts";
import { bucket } from "./area.ts";
import { ListPage } from "./ListPage.tsx";
import { dayLabel, view, where, type Goal, type Kind } from "./logic.ts";

/** The open goals by category. A tap opens a goal (a list or collection: its entries), a long press
 * changes it. */
export function Bucket() {
  useSyncExternalStore(bucket.subscribe, bucket.snapshot);
  const [text, setText] = useState("");
  const [unfolded, setUnfolded] = useState<number[]>(() => load<number[]>("bucket.unfolded") ?? []);
  const [shown, setShown] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const { groups, reached } = view(bucket.state, bucket.pending);
  const goals = [...groups.flatMap((c) => c.open), ...reached];
  const goal = (uid: string | null) => goals.find((g) => g.uid === uid);
  const searching = text.trim() !== "";
  const fits = (g: Goal) => !searching || has(text, g.title, g.notes, where(g.town, g.iso));
  const found = groups.map((c) => ({ ...c, open: c.open.filter(fits) })).filter((c) => c.open.length);
  const done = reached.filter(fits);

  function fold(id: number, open: boolean) {
    const now = open ? [...new Set([...unfolded, id])] : unfolded.filter((x) => x !== id);
    setUnfolded(now);
    save("bucket.unfolded", now);
  }
  const row = (g: Goal) => (
    <li key={g.uid}>
      <button onClick={() => setShown(g.uid)} onContextMenu={longPress(() => setChanging(g.uid))}>
        <span className="name">
          {g.title}
          {g.count !== null && (
            <small>
              {g.count} von {g.target}
            </small>
          )}
          {g.done_on && <small>{dayLabel(g.done_on)}</small>}
          {(g.town || g.notes) && <em className="line">{[where(g.town, g.iso), g.notes].filter(Boolean).join(" · ")}</em>}
        </span>
        {g.entries && (
          <span className="more" aria-hidden="true">
            ›
          </span>
        )}
      </button>
    </li>
  );
  if (!bucket.state && !goals.length)
    return (
      <main>
        <p className="empty">Deine Bucketlist erscheint hier nach dem ersten Abgleich mit dem PC.</p>
      </main>
    );
  const open = goal(shown);
  const edited = goal(changing);
  return (
    <main>
      <div className="add top">
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Ziel suchen" aria-label="Ziel suchen" autoComplete="off" enterKeyHint="search" />
        <button className="primary" onClick={() => setAdding(true)} aria-label="Neues Ziel">
          +
        </button>
      </div>
      {found.map((c) => (
        <details key={c.id} className="card goals" open={searching || unfolded.includes(c.id)}>
          <summary
            onClick={(e) => {
              e.preventDefault(); // open or not is kept here
              if (!searching) fold(c.id, !unfolded.includes(c.id));
            }}
          >
            {c.name}
            <small>{c.open.length}</small>
          </summary>
          <ul>{c.open.map(row)}</ul>
        </details>
      ))}
      {searching && !found.length && !done.length && <p className="empty">Nichts gefunden. Mit + wird daraus ein neues Ziel.</p>}
      {done.length > 0 && (
        <section className="plain">
          <h2>Kürzlich erreicht</h2>
          <ul>{done.map(row)}</ul>
        </section>
      )}
      {open &&
        (open.entries ? (
          <ListPage goal={open} onClose={() => setShown(null)} onChange={() => setChanging(open.uid)} />
        ) : (
          <GoalSheet
            goal={open}
            onClose={() => setShown(null)}
            onChange={() => {
              setShown(null);
              setChanging(open.uid);
            }}
          />
        ))}
      {adding && (
        <GoalForm
          start={text.trim()}
          onClose={() => setAdding(false)}
          onAdded={(category) => {
            setText("");
            if (category !== null) fold(category, true);
          }}
        />
      )}
      {edited && <GoalForm goal={edited} start="" onClose={() => setChanging(null)} />}
    </main>
  );
}

/** On the phone a long press asks for the context menu. */
const longPress = (f: () => void) => (e: MouseEvent) => {
  e.preventDefault();
  f();
};

const BY_ITSELF: Partial<Record<Kind, string>> = {
  weight: "Wird von selbst erreicht, sobald dein Gewicht tief genug ist.",
  counter: "Die Zahl änderst du am PC.",
  streets: "Zählt von selbst: deine abgelaufenen Strassen.",
  places: "Zählt von selbst: deine besuchten Orte.",
  owned: "Zählt von selbst: deine Sammlungen.",
};

/** All about one goal; one ticked by hand is reached here. */
function GoalSheet({ goal, onClose, onChange }: { goal: Goal; onClose: () => void; onChange: () => void }) {
  const today = iso(new Date());
  const [day, setDay] = useState(goal.done_on ?? today);
  function done(done_on: string | null) {
    if (done_on !== goal.done_on) bucket.add({ id: newId(), type: "item.done", uid: goal.uid, done_on });
    onClose();
  }
  const spot = where(goal.town, goal.iso);
  const onMap = goal.lat != null && goal.lon != null;
  return (
    <Dialog title={goal.title} onClose={onClose}>
      {goal.count !== null && (
        <p>
          {goal.count} von {goal.target}
        </p>
      )}
      {(spot || onMap) && (
        <p>
          {spot} {onMap && <a href={`geo:${goal.lat},${goal.lon}?q=${goal.lat},${goal.lon}(${encodeURIComponent(goal.title)})`}>Karte öffnen</a>}
        </p>
      )}
      {goal.notes && <p className="notes">{goal.notes}</p>}
      {goal.auto && <p className="hint">{(goal.kind && BY_ITSELF[goal.kind]) ?? "Zählt von selbst."}</p>}
      <form
        onSubmit={(e) => {
          e.preventDefault();
          done(day);
        }}
      >
        {!goal.auto && (
          <label>
            Erreicht am
            <input type="date" value={day} max={today} required onChange={(e) => setDay(e.target.value)} />
          </label>
        )}
        <div className="buttons">
          <button type="button" className="left" onClick={onChange}>
            Ändern
          </button>
          {goal.done_on && !goal.auto && (
            <button type="button" className="danger" onClick={() => done(null)}>
              Doch noch offen
            </button>
          )}
          <button type="button" onClick={onClose}>
            Schliessen
          </button>
          {!goal.auto && (
            <button className="primary" disabled={!day}>
              {goal.done_on ? "Speichern" : "Erreicht"}
            </button>
          )}
        </div>
      </form>
    </Dialog>
  );
}

/** A new goal, or title, category, notes and deleting of one. Its place and kind are chosen on the PC. */
function GoalForm({ goal, start, onClose, onAdded }: { goal?: Goal; start: string; onClose: () => void; onAdded?: (category: number | null) => void }) {
  const categories = bucket.state?.categories ?? [];
  const [title, setTitle] = useState(goal?.title ?? start);
  const [notes, setNotes] = useState(goal?.notes ?? "");
  const [category, setCategory] = useState<number | null>(() => {
    const id = goal ? goal.category : load<number>("bucket.category");
    return categories.some((c) => c.id === id) ? id : (categories[0]?.id ?? null);
  });
  const clean = title.split(/\s+/).filter(Boolean).join(" ");
  function submit(e: FormEvent) {
    e.preventDefault();
    if (goal) {
      const change = {
        ...(clean !== goal.title ? { title: clean } : {}),
        ...(notes.trim() !== (goal.notes ?? "") ? { notes: notes.trim() } : {}),
        ...(category !== null && category !== goal.category ? { category } : {}),
      };
      if (Object.keys(change).length) bucket.add({ id: newId(), type: "item.set", uid: goal.uid, ...change });
    } else {
      bucket.add({ id: newId(), type: "item.add", uid: newId(), category, title: clean, notes: notes.trim() });
      save("bucket.category", category);
      onAdded?.(category);
    }
    onClose();
  }
  return (
    <Dialog title={goal ? "Ziel ändern" : "Neues Ziel"} onClose={onClose}>
      <form onSubmit={submit}>
        <label>
          Titel
          <input value={title} onChange={(e) => setTitle(e.target.value)} autoFocus={!goal} autoComplete="off" maxLength={200} />
        </label>
        {categories.length > 1 && (
          <label>
            Kategorie
            <select value={category ?? ""} onChange={(e) => setCategory(Number(e.target.value))}>
              {categories.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
          </label>
        )}
        <label>
          Notizen (optional)
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} />
        </label>
        {goal?.entries && <p className="hint">Löschen kannst du diese Liste nur am PC.</p>}
        <div className="buttons">
          {goal && !goal.auto && (
            <button
              type="button"
              className="danger"
              onClick={() => {
                if (!window.confirm(`«${goal.title}» löschen? Das Ziel verschwindet auch auf dem PC.`)) return;
                bucket.add({ id: newId(), type: "item.delete", uid: goal.uid });
                onClose();
              }}
            >
              Löschen
            </button>
          )}
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!clean}>
            {goal ? "Speichern" : "Hinzufügen"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
