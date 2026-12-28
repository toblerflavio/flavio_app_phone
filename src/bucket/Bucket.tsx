import { useState, useSyncExternalStore, type FormEvent } from "react";
import { Dialog } from "../core/Dialog.tsx";
import { load, newId, save } from "../core/store.ts";
import { iso } from "../today/logic.ts";
import { bucket } from "./area.ts";
import { dayLabel, view, type Goal } from "./logic.ts";

/** The open goals by category; a tap on one marks it as reached. Everything else is done on the PC. */
export function Bucket() {
  useSyncExternalStore(bucket.subscribe, bucket.snapshot);
  const [changing, setChanging] = useState<Goal | null>(null);
  const { groups, reached } = view(bucket.state, bucket.pending);
  const row = (g: Goal) => (
    <li key={g.uid}>
      <button role="checkbox" aria-checked={!!g.done_on} disabled={g.auto} onClick={() => setChanging(g)}>
        <span className="box" aria-hidden="true" />
        <span className="name">
          {g.title}
          {g.count !== null && (
            <small>
              {g.count} von {g.target}
            </small>
          )}
          {g.done_on && <small>{dayLabel(g.done_on)}</small>}
        </span>
      </button>
    </li>
  );
  return (
    <main>
      {bucket.state ? <AddGoal /> : <p className="empty">Deine Bucketlist erscheint hier nach dem ersten Abgleich mit dem PC.</p>}
      {groups.map((c) => (
        <section key={c.id}>
          <h2>{c.name}</h2>
          <ul>{c.open.map(row)}</ul>
        </section>
      ))}
      {reached.length > 0 && (
        <section className="plain">
          <h2>Kürzlich erreicht</h2>
          <ul>{reached.map(row)}</ul>
        </section>
      )}
      {changing && <ReachedDialog goal={changing} onClose={() => setChanging(null)} />}
    </main>
  );
}

/** Only the title and the category: the rest is filled in on the PC (its page "Handy"). */
function AddGoal() {
  const categories = bucket.state?.categories ?? [];
  const [title, setTitle] = useState("");
  const [chosen, setChosen] = useState(() => load<number>("bucket.category"));
  const category = categories.find((c) => c.id === chosen) ?? categories[0];
  const clean = title.split(/\s+/).filter(Boolean).join(" ");
  function submit(e: FormEvent) {
    e.preventDefault();
    if (!clean) return;
    bucket.add({ id: newId(), type: "item.add", uid: newId(), category: category?.id ?? null, title: clean });
    setTitle("");
  }
  return (
    <section>
      <form className="add" style={{ marginTop: 0 }} onSubmit={submit}>
        <input value={title} onChange={(e) => setTitle(e.target.value)} placeholder="Neues Ziel" aria-label="Neues Ziel" autoComplete="off" enterKeyHint="done" maxLength={200} />
        <button className="primary" disabled={!clean} aria-label="Hinzufügen">
          +
        </button>
      </form>
      {categories.length > 1 && (
        <div className="found" role="group" aria-label="Kategorie">
          {categories.map((c) => (
            <button
              key={c.id}
              className="chip"
              aria-pressed={c.id === category?.id}
              onClick={() => {
                setChosen(c.id);
                save("bucket.category", c.id);
              }}
            >
              {c.name}
            </button>
          ))}
        </div>
      )}
    </section>
  );
}

function ReachedDialog({ goal, onClose }: { goal: Goal; onClose: () => void }) {
  const today = iso(new Date());
  const [day, setDay] = useState(goal.done_on ?? today);
  function done(done_on: string | null) {
    if (done_on !== goal.done_on) bucket.add({ id: newId(), type: "item.done", uid: goal.uid, done_on });
    onClose();
  }
  return (
    <Dialog title={goal.title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          done(day);
        }}
      >
        <label>
          Erreicht am
          <input type="date" value={day} max={today} required onChange={(e) => setDay(e.target.value)} />
        </label>
        <div className="buttons">
          {goal.done_on && (
            <button type="button" className="danger" onClick={() => done(null)}>
              Doch noch offen
            </button>
          )}
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!day}>
            {goal.done_on ? "Speichern" : "Erreicht"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}
