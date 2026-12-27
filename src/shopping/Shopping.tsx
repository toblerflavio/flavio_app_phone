import { useEffect, useRef, useState, useSyncExternalStore, type FormEvent, type MouseEvent } from "react";
import { Dialog } from "../core/Dialog.tsx";
import { load, newId, save } from "../core/store.ts";
import { shopping } from "./area.ts";
import { dayLabel, matches, openCount, view, type Item, type List } from "./logic.ts";

const UNDO_MS = 6000;

export function Shopping() {
  useSyncExternalStore(shopping.subscribe, shopping.snapshot);
  const [shown, setShown] = useState<string[] | null>(() => load<string[]>("shopping.shown"));
  const [adding, setAdding] = useState(false);
  const [changing, setChanging] = useState<List | null>(null);
  const [editing, setEditing] = useState<{ item: Item; list: List } | null>(null);
  const { leaving, finish, undo } = useFinish();

  const lists = view(shopping.state, shopping.pending).map((l) => ({ ...l, items: l.items.filter((i) => !leaving.includes(i.uid)) }));
  const isShown = (l: List) => (shown ? shown.includes(l.uid) : l === lists[0]);
  const visible = lists.filter(isShown);
  useAwake(visible.some((l) => openCount(l) > 0));

  function show(uids: string[]) {
    setShown(uids);
    save("shopping.shown", uids);
  }
  const toggle = (l: List) => show(isShown(l) ? visible.filter((x) => x.uid !== l.uid).map((x) => x.uid) : [...visible.map((x) => x.uid), l.uid]);

  return (
    <main>
      <div className="picker" role="group" aria-label="Listen anzeigen">
        {lists.map((l) => (
          <button key={l.uid} className="chip" aria-pressed={isShown(l)} onClick={() => toggle(l)} onContextMenu={longPress(() => setChanging(l))}>
            <span>
              {l.name}
              {l.day && <small>{dayLabel(l.day)}</small>}
            </span>
            {openCount(l) > 0 && <b>{openCount(l)}</b>}
          </button>
        ))}
        <button className="chip new" onClick={() => setAdding(true)}>
          + Liste
        </button>
      </div>
      {lists.length === 0 && <p className="empty">{shopping.state ? "Noch keine Listen." : "Deine Listen erscheinen hier nach dem ersten Abgleich mit dem PC."}</p>}
      {lists.length > 0 && visible.length === 0 && <p className="empty">Tippe oben die Listen an, die du sehen willst.</p>}
      {visible.map((l) => (
        <ListCard key={l.uid} list={l} onChange={() => setChanging(l)} onEdit={(item) => setEditing({ item, list: l })} onFinish={() => finish(l.items.filter((i) => i.done).map((i) => i.uid))} />
      ))}
      {leaving.length > 0 && (
        <div className="toast" role="status">
          {leaving.length === 1 ? "1 Ding entfernt" : `${leaving.length} Dinge entfernt`}
          <button onClick={undo}>Rückgängig</button>
        </div>
      )}
      {adding && <ListDialog lists={lists} onClose={() => setAdding(false)} onAdded={(uid) => show([...visible.map((x) => x.uid), uid])} />}
      {changing && <ListDialog list={changing} lists={lists} onClose={() => setChanging(null)} />}
      {editing && <EditItem {...editing} lists={lists} onClose={() => setEditing(null)} />}
    </main>
  );
}

/** On the phone a long press asks for the context menu. */
const longPress = (f: () => void) => (e: MouseEvent) => {
  e.preventDefault();
  f();
};

function ListCard({ list, onChange, onEdit, onFinish }: { list: List; onChange: () => void; onEdit: (i: Item) => void; onFinish: () => void }) {
  const [text, setText] = useState("");
  const input = useRef<HTMLInputElement>(null);
  const found = matches(text, shopping.state?.known ?? [], list.items);
  function add(what: string) {
    const t = what.split(/\s+/).filter(Boolean).join(" ");
    if (!t) return;
    shopping.add({ id: newId(), type: "item.add", uid: newId(), list: list.uid, text: t });
    setText("");
    input.current?.focus();
  }
  return (
    <section>
      <h2 onContextMenu={longPress(onChange)}>
        {list.name}
        {list.day && <small>{dayLabel(list.day)}</small>}
      </h2>
      <ul>
        {list.items.map((i) => (
          <li key={i.uid}>
            <button
              role="checkbox"
              aria-checked={i.done}
              onClick={() => shopping.add({ id: newId(), type: "item.set", uid: i.uid, done: !i.done })}
              onContextMenu={longPress(() => onEdit(i))}
            >
              <span className="box" aria-hidden="true" />
              <span className="name">
                {i.name}
                {i.amount && <small>{i.amount}</small>}
                {i.recipes.length > 0 && <em>für {i.recipes.join(", ")}</em>}
              </span>
            </button>
          </li>
        ))}
      </ul>
      {list.items.length === 0 && <p className="empty">Nichts zu kaufen.</p>}
      <form
        className="add"
        onSubmit={(e) => {
          e.preventDefault();
          add(text);
        }}
      >
        <input ref={input} value={text} onChange={(e) => setText(e.target.value)} placeholder="Was brauchst du?" aria-label={`Auf ${list.name} setzen`} autoComplete="off" enterKeyHint="done" maxLength={200} />
        <button className="primary" disabled={!text.trim()} aria-label="Hinzufügen">
          +
        </button>
      </form>
      {found.length > 0 && (
        <div className="found">
          {found.map((f) => (
            <button key={f} onClick={() => add(f)}>
              {f}
            </button>
          ))}
        </div>
      )}
      {list.items.some((i) => i.done) && (
        <button className="finish" onClick={onFinish}>
          Einkauf fertig
        </button>
      )}
    </section>
  );
}

/** A new list, or name, date and deleting of one. */
function ListDialog({ list, lists, onClose, onAdded }: { list?: List; lists: List[]; onClose: () => void; onAdded?: (uid: string) => void }) {
  const [name, setName] = useState(list?.name ?? "");
  const [day, setDay] = useState(list?.day ?? "");
  const clean = name.split(/\s+/).filter(Boolean).join(" ");
  const taken = lists.some((l) => l.uid !== list?.uid && l.name.toLowerCase() === clean.toLowerCase());
  function submit(e: FormEvent) {
    e.preventDefault();
    if (list) {
      const change = { ...(clean !== list.name ? { name: clean } : {}), ...(day !== (list.day ?? "") ? { day: day || null } : {}) };
      if (Object.keys(change).length) shopping.add({ id: newId(), type: "list.set", uid: list.uid, ...change });
    } else {
      const uid = newId();
      shopping.add({ id: newId(), type: "list.add", uid, name: clean, day: day || null });
      onAdded?.(uid);
    }
    onClose();
  }
  function remove(l: List) {
    const n = openCount(l);
    const what = n === 0 ? "" : n === 1 ? " mit 1 offenen Ding" : ` mit ${n} offenen Dingen`;
    if (!window.confirm(`«${l.name}»${what} löschen? Sie verschwindet auch auf dem PC.`)) return;
    shopping.add({ id: newId(), type: "list.delete", uid: l.uid });
    onClose();
  }
  return (
    <Dialog title={list ? "Liste ändern" : "Neue Liste"} onClose={onClose}>
      <form onSubmit={submit}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} placeholder="z. B. ein Laden" autoFocus={!list} autoComplete="off" maxLength={100} />
        </label>
        <label>
          Datum (optional)
          <input type="date" value={day} onChange={(e) => setDay(e.target.value)} />
        </label>
        {taken && <p className="error">Eine Liste mit diesem Namen gibt es schon.</p>}
        <div className="buttons">
          {list && (
            <button type="button" className="danger" onClick={() => remove(list)}>
              Löschen
            </button>
          )}
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!clean || taken}>
            {list ? "Speichern" : "Erstellen"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

function EditItem({ item, list, lists, onClose }: { item: Item; list: List; lists: List[]; onClose: () => void }) {
  const [text, setText] = useState(item.text);
  const [to, setTo] = useState(list.uid);
  const clean = text.split(/\s+/).filter(Boolean).join(" ");
  function submit(e: FormEvent) {
    e.preventDefault();
    const change = { ...(clean !== item.text ? { text: clean } : {}), ...(to !== list.uid ? { list: to } : {}) };
    if (Object.keys(change).length) shopping.add({ id: newId(), type: "item.set", uid: item.uid, ...change });
    onClose();
  }
  return (
    <Dialog title="Ändern" onClose={onClose}>
      <form onSubmit={submit}>
        <label>
          Text
          <input value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" maxLength={200} />
        </label>
        <label>
          Liste
          <select value={to} onChange={(e) => setTo(e.target.value)}>
            {lists.map((l) => (
              <option key={l.uid} value={l.uid}>
                {l.name}
              </option>
            ))}
          </select>
        </label>
        <div className="buttons">
          <button
            type="button"
            className="danger"
            onClick={() => {
              shopping.add({ id: newId(), type: "item.delete", uid: item.uid });
              onClose();
            }}
          >
            Löschen
          </button>
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!clean}>
            Speichern
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** "Einkauf fertig": hides the lines at once and deletes them when the time to undo is over. */
function useFinish() {
  const [leaving, setLeaving] = useState<string[]>([]);
  const now = useRef<string[]>([]);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  function put(uids: string[]) {
    now.current = uids;
    setLeaving(uids);
  }
  function commit() {
    clearTimeout(timer.current);
    const uids = now.current;
    if (!uids.length) return;
    put([]);
    shopping.add(...uids.map((uid) => ({ id: newId(), type: "item.delete" as const, uid })));
  }
  useEffect(() => {
    window.addEventListener("pagehide", commit);
    return () => {
      window.removeEventListener("pagehide", commit);
      commit();
    };
  }, []);
  return {
    leaving,
    finish: (uids: string[]) => {
      commit();
      put(uids);
      timer.current = setTimeout(commit, UNDO_MS);
    },
    undo: () => {
      clearTimeout(timer.current);
      put([]);
    },
  };
}

/** Keeps the screen on while there is something to buy. */
function useAwake(on: boolean) {
  useEffect(() => {
    if (!on || !("wakeLock" in navigator)) return;
    let lock: WakeLockSentinel | null = null;
    let over = false;
    const ask = async () => {
      if (document.visibilityState !== "visible") return;
      try {
        const got = await navigator.wakeLock.request("screen");
        if (over) void got.release();
        else lock = got;
      } catch {
        // low battery: the phone decides
      }
    };
    void ask();
    document.addEventListener("visibilitychange", ask);
    return () => {
      over = true;
      document.removeEventListener("visibilitychange", ask);
      void lock?.release();
    };
  }, [on]);
}
