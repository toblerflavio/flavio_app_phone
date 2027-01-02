import { useEffect, useState, useSyncExternalStore, type MouseEvent, type ReactNode } from "react";
import { load, newId, save } from "../core/store.ts";
import { iso } from "../today/logic.ts";
import { collections as area } from "./area.ts";
import { findPokemon, findThings, line, missing, open, owned, view, type Pokemon, type Thing } from "./logic.ts";
import { PokemonSheet, ThingForm, ThingSheet } from "./sheets.tsx";

const MOST = 50; // rows of one collection while searching: a single letter finds hundreds
const UNDO_MS = 7000;
type Scope = number | "pokemon" | null; // null: everything

/** On the phone a long press asks for the context menu. */
const longPress = (f: () => void) => (e: MouseEvent) => {
  e.preventDefault();
  f();
};

/** Do I have that already? A search through everything or one collection, the wishes, and what is
 * still missing in the living dex. */
export function Collections() {
  useSyncExternalStore(area.subscribe, area.snapshot);
  const [text, setText] = useState("");
  const [scope, setScope] = useState<Scope>(null);
  const [unfolded, setUnfolded] = useState<string[]>(() => load<string[]>("collections.unfolded") ?? []);
  const [shown, setShown] = useState<string | null>(null);
  const [changing, setChanging] = useState<string | null>(null);
  const [adding, setAdding] = useState(false);
  const [pokemon, setPokemon] = useState<string | null>(null);
  const [toast, setToast] = useState<{ text: string; undo: () => void } | null>(null);
  useEffect(() => {
    if (!toast) return;
    const timer = setTimeout(() => setToast(null), UNDO_MS);
    return () => clearTimeout(timer);
  }, [toast]);

  const { collections, things, dex } = view(area.state, area.pending);
  if (!area.state && !things.length)
    return (
      <main>
        <p className="empty">Deine Sammlungen erscheinen hier nach dem ersten Abgleich mit dem PC.</p>
      </main>
    );
  const searching = text.trim() !== "";
  const thing = (uid: string | null) => things.find((t) => t.uid === uid);
  const inScope = things.filter((t) => scope === null || t.collection === scope);
  const found = searching ? findThings(inScope, collections, text) : inScope;
  const wishes = found.filter((t) => t.status !== "owned");
  const groups = collections.map((c) => ({ c, list: found.filter((t) => t.collection === c.id && t.status === "owned") })).filter((g) => g.list.length);
  const dexRows = !dex || (scope !== null && scope !== "pokemon") ? [] : searching ? findPokemon(dex.list, text) : missing(dex);
  const filled = new Set(things.map((t) => t.collection));
  const scopes: { id: Scope; name: string }[] = [
    { id: null, name: "Alle" },
    ...(dex ? [{ id: "pokemon" as const, name: "Pokémon" }] : []),
    ...collections.filter((c) => filled.has(c.id)).map((c) => ({ id: c.id, name: c.name })),
  ];

  function fold(id: string, unfold: boolean) {
    const now = unfold ? [...new Set([...unfolded, id])] : unfolded.filter((x) => x !== id);
    setUnfolded(now);
    save("collections.unfolded", now);
  }
  function bought(t: Thing) {
    area.add({ id: newId(), type: "item.set", uid: t.uid, status: "owned", acquired: iso(new Date()) });
    setShown(null);
    setToast({ text: `«${t.name}» gehört jetzt dir`, undo: () => area.add({ id: newId(), type: "item.set", uid: t.uid, status: t.status }) });
  }
  function place([key, , name]: Pokemon, have: boolean) {
    const set = (x: boolean) => area.add({ id: newId(), type: "pokemon.set", key, have: x });
    set(have);
    setPokemon(null);
    setToast({ text: have ? `${name} ist im Living Dex` : `${name} ist nicht mehr im Living Dex`, undo: () => set(!have) });
  }

  const label = (t: Thing, more = "") => {
    const sub = [more, line(t, collections.find((c) => c.id === t.collection))].filter(Boolean).join(" · ");
    return (
      <span className="name">
        {t.name}
        {t.quantity && <small>×{t.quantity}</small>}
        {t.status === "preordered" && <small>vorbestellt</small>}
        {sub && <em className="line">{sub}</em>}
      </span>
    );
  };
  const tap = (t: Thing) => ({ onClick: () => setShown(t.uid), onContextMenu: longPress(() => (open(t) ? setChanging(t.uid) : setShown(t.uid))) });
  /** Folded, unless it's the only one asked for. */
  const card = (id: string, name: string, count: string, rows: ReactNode, rest = 0) => {
    const always = searching || scope !== null;
    return (
      <details key={id} className="card goals" open={always || unfolded.includes(id)}>
        <summary
          onClick={(e) => {
            e.preventDefault(); // open or not is kept here
            if (!always) fold(id, !unfolded.includes(id));
          }}
        >
          {name}
          <small>{count}</small>
        </summary>
        <ul>{rows}</ul>
        {rest > 0 && <p className="hint rest">… und {rest} weitere. Tippe mehr vom Namen ein.</p>}
      </details>
    );
  };
  const cut = <T,>(list: T[]) => (searching ? list.slice(0, MOST) : list);
  const over = (list: unknown[]) => (searching ? Math.max(0, list.length - MOST) : 0);

  const seen = thing(shown);
  const edited = thing(changing);
  const entry = dex?.list.find((p) => p[0] === pokemon);
  return (
    <main>
      <div className="add top">
        <input type="search" value={text} onChange={(e) => setText(e.target.value)} placeholder="Habe ich das schon?" aria-label="Sammlungen durchsuchen" autoComplete="off" enterKeyHint="search" />
        <button className="primary" onClick={() => setAdding(true)} aria-label="Neues Ding">
          +
        </button>
      </div>
      <div className="scopes" role="group" aria-label="Wo gesucht wird">
        {scopes.map((s) => (
          <button key={s.id ?? "all"} className="chip" aria-pressed={scope === s.id} onClick={() => setScope(s.id)}>
            {s.name}
          </button>
        ))}
      </div>
      {(wishes.length > 0 || (!searching && scope === null)) && (
        <section className="wishes">
          <h2>Wunschliste</h2>
          {wishes.length === 0 && <p className="empty">Noch keine Wünsche. Mit + schreibst du einen auf.</p>}
          <ul>
            {wishes.map((t) => (
              <li key={t.uid}>
                <button {...tap(t)}>{label(t, scope === null ? collections.find((c) => c.id === t.collection)?.name : "")}</button>
                <button className="got" onClick={() => bought(t)}>
                  Gekauft
                </button>
              </li>
            ))}
          </ul>
        </section>
      )}
      {dex &&
        (searching ? dexRows.length > 0 : scope === null || scope === "pokemon") &&
        card(
          "pokemon",
          searching ? "Pokémon" : "Pokémon: fehlen noch",
          String(dexRows.length),
          cut(dexRows).map((p) => (
            <li key={p[0]}>
              {searching ? (
                <button onClick={() => setPokemon(p[0])}>
                  <span className="name">
                    {p[2]}
                    <small>#{p[1]}</small>
                    <em>{owned(p)}</em>
                  </span>
                </button>
              ) : (
                <button role="checkbox" aria-checked={false} onClick={() => place(p, true)}>
                  <span className="box" aria-hidden="true" />
                  <span className="name">
                    {p[2]}
                    <small>#{p[1]}</small>
                  </span>
                </button>
              )}
            </li>
          )),
          over(dexRows),
        )}
      {!searching && scope === "pokemon" && dexRows.length === 0 && <p className="empty">Dein Living Dex ist vollständig.</p>}
      {groups.map(({ c, list }) =>
        card(
          String(c.id),
          c.name,
          String(list.length),
          cut(list).map((t) => (
            <li key={t.uid}>
              <button {...tap(t)}>{label(t)}</button>
            </li>
          )),
          over(list),
        ),
      )}
      {searching && !found.length && !dexRows.length && <p className="empty">Nichts gefunden, das hast du also noch nicht. Mit + kommt es auf die Wunschliste oder in die Sammlung.</p>}
      {toast && (
        <div className="toast" role="status">
          {toast.text}
          <button
            onClick={() => {
              toast.undo();
              setToast(null);
            }}
          >
            Rückgängig
          </button>
        </div>
      )}
      {seen && (
        <ThingSheet
          thing={seen}
          things={things}
          collection={collections.find((c) => c.id === seen.collection)}
          onClose={() => setShown(null)}
          onBought={() => bought(seen)}
          onChange={() => {
            setShown(null);
            setChanging(seen.uid);
          }}
        />
      )}
      {entry && <PokemonSheet pokemon={entry} onClose={() => setPokemon(null)} onSet={(have) => place(entry, have)} />}
      {adding && <ThingForm collections={collections} name={text.trim()} collection={typeof scope === "number" ? scope : null} onClose={() => setAdding(false)} onSaved={() => setText("")} />}
      {edited && <ThingForm collections={collections} thing={edited} name="" collection={null} onClose={() => setChanging(null)} />}
    </main>
  );
}
