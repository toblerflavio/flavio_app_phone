import { useEffect, useState } from "react";
import { Dialog } from "../core/Dialog.tsx";
import { newId } from "../core/store.ts";
import { has } from "../core/text.ts";
import { iso } from "../today/logic.ts";
import { bucket } from "./area.ts";
import { byGroup, country, dayLabel, findPlaces, type Entry, type Goal, type Place } from "./logic.ts";
import { loadPlaces } from "./places.ts";

const PICK: Record<string, string> = { zoos: "Zoo oder Aquarium, Name oder Ort", coasters: "Achterbahn, Name oder Park" };

/** What is typed for a new entry: one of the list, or a name of your own. */
interface New {
  name: string;
  place: string | null;
  town: string | null;
}

/** The entries of a list (to tick) or a collection (to add to), over the whole screen. */
export function ListPage({ goal, onClose, onChange }: { goal: Goal; onClose: () => void; onChange: () => void }) {
  const collect = goal.kind === "collect";
  const [text, setText] = useState("");
  const [hide, setHide] = useState(false);
  const [adding, setAdding] = useState<New | null>(null);
  const [changing, setChanging] = useState<Entry | null>(null);
  const places = usePlaces(collect ? goal.list : null);
  const entries = goal.entries ?? [];
  const clean = text.split(/\s+/).filter(Boolean).join(" ");
  const fitting = entries.filter((e) => (!clean || has(clean, e.name, e.town, e.grp)) && !(hide && !collect && e.done));
  // a collection: the newest first
  const shown = collect ? [...fitting].sort((a, b) => (b.done_on ?? "").localeCompare(a.done_on ?? "")) : fitting;
  const have = new Set(entries.map((e) => e.place).filter(Boolean));
  const found = findPlaces(places, clean).filter(([id]) => !have.has(id));
  const row = (e: Entry) => (
    <li key={e.uid}>
      <button {...(collect ? {} : { role: "checkbox", "aria-checked": e.done })} disabled={e.fixed} onClick={() => setChanging(e)}>
        {!collect && <span className="box" aria-hidden="true" />}
        <span className="name">
          {e.name}
          {e.done_on && <small>{dayLabel(e.done_on)}</small>}
          {e.town && <em>{e.town}</em>}
        </span>
      </button>
    </li>
  );
  return (
    <Dialog title={goal.title} className="page" onClose={onClose}>
      <div className="bar">
        <p>
          {goal.count} von {goal.target}
        </p>
        <button onClick={onChange}>Ändern</button>
        <button onClick={onClose}>Schliessen</button>
      </div>
      {goal.notes && <p className="notes">{goal.notes}</p>}
      <div className="add">
        <input
          type="search"
          value={text}
          onChange={(e) => setText(e.target.value)}
          placeholder={collect ? (PICK[goal.list ?? ""] ?? "Suchen oder neu eintragen") : "Suchen"}
          aria-label={collect ? "Suchen oder neu eintragen" : "Suchen"}
          autoComplete="off"
          enterKeyHint="search"
          maxLength={200}
        />
      </div>
      {collect && clean && (
        <>
          <h3>Neu eintragen</h3>
          <ul className="wide">
            {found.map(([id, name, land, town]) => (
              <li key={id}>
                <button onClick={() => setAdding({ name, place: id, town })}>
                  <span className="name">
                    {name}
                    <em>{[town, country(land)].filter(Boolean).join(", ")}</em>
                  </span>
                </button>
              </li>
            ))}
            <li>
              <button onClick={() => setAdding({ name: clean, place: null, town: null })}>
                <span className="name">
                  «{clean}»{goal.list && <em>so eintragen, ohne Ort</em>}
                </span>
              </button>
            </li>
          </ul>
          {shown.length > 0 && <h3>Schon dabei</h3>}
        </>
      )}
      {!collect && entries.some((e) => e.done) && (
        <label className="check">
          <input type="checkbox" checked={hide} onChange={(e) => setHide(e.target.checked)} />
          Erledigte ausblenden
        </label>
      )}
      {entries.some((e) => e.fixed) && <p className="hint">Was du besitzt, kommt aus deiner Sammlung am PC.</p>}
      {byGroup(shown).map(([name, list]) => (
        <div key={name}>
          {name && <h3>{name}</h3>}
          <ul className="wide">{list.map(row)}</ul>
        </div>
      ))}
      {!shown.length && !(collect && clean) && <p className="empty">{clean ? "Nichts gefunden." : hide ? "Alles erledigt." : "Noch nichts eingetragen."}</p>}
      {adding && (
        <EntryForm
          title={adding.name}
          onClose={() => setAdding(null)}
          onSave={(done_on) => {
            bucket.add({ id: newId(), type: "entry.add", uid: newId(), item: goal.uid, done_on, ...adding });
            setText("");
          }}
        />
      )}
      {changing && (
        <EntryForm
          title={changing.name}
          entry={changing}
          name={collect && !changing.place ? changing.name : undefined}
          remove={collect ? "Löschen" : "Doch noch offen"}
          onClose={() => setChanging(null)}
          onSave={(done_on, name) => bucket.add({ id: newId(), type: "entry.set", uid: changing.uid, done_on, ...(name ? { name } : {}) })}
          onRemove={() => {
            if (!collect) bucket.add({ id: newId(), type: "entry.set", uid: changing.uid, done_on: null });
            else if (window.confirm(`«${changing.name}» löschen? Der Eintrag verschwindet auch auf dem PC.`)) bucket.add({ id: newId(), type: "entry.delete", uid: changing.uid });
            else return false;
            return true;
          }}
        />
      )}
    </Dialog>
  );
}

/** The day of an entry; name: given if it can be changed. */
function EntryForm({ title, entry, name: old, remove, onClose, onSave, onRemove }: {
  title: string;
  entry?: Entry;
  name?: string;
  remove?: string;
  onClose: () => void;
  onSave: (day: string, name?: string) => void;
  onRemove?: () => boolean;
}) {
  const today = iso(new Date());
  // done, but the day isn't known: not today by accident
  const [day, setDay] = useState(entry?.done ? (entry.done_on ?? "") : today);
  const [name, setName] = useState(old ?? "");
  const clean = name.split(/\s+/).filter(Boolean).join(" ");
  return (
    <Dialog title={title} onClose={onClose}>
      <form
        onSubmit={(e) => {
          e.preventDefault();
          const renamed = old !== undefined && clean !== old;
          if (!entry?.done || day !== entry.done_on || renamed) onSave(day, renamed ? clean : undefined);
          onClose();
        }}
      >
        {old !== undefined && (
          <label>
            Name
            <input value={name} onChange={(e) => setName(e.target.value)} autoComplete="off" maxLength={200} />
          </label>
        )}
        <label>
          Datum
          <input type="date" value={day} max={today} required onChange={(e) => setDay(e.target.value)} />
        </label>
        <div className="buttons">
          {entry?.done && onRemove && (
            <button type="button" className="danger" onClick={() => onRemove() && onClose()}>
              {remove}
            </button>
          )}
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!day || (old !== undefined && !clean)}>
            {entry?.done ? "Speichern" : entry ? "Erledigt" : "Eintragen"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function usePlaces(list: string | null | undefined): Place[] {
  const [places, setPlaces] = useState<Place[]>([]);
  useEffect(() => {
    if (list) loadPlaces(list).then(setPlaces, () => undefined); // not there: a name of your own still works
  }, [list]);
  return places;
}
