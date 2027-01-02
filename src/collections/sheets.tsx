import { useEffect, useState, type FormEvent } from "react";
import { Dialog } from "../core/Dialog.tsx";
import { Picture, PhotoSource } from "../core/PhotoParts.tsx";
import { keepPhoto } from "../core/photos.ts";
import { load, newId, save } from "../core/store.ts";
import { collections as area } from "./area.ts";
import { details, open, owned, type Collection, type Pokemon, type Thing } from "./logic.ts";

/** All about one thing. */
export function ThingSheet({ thing, things, collection, onClose, onBought, onChange }: {
  thing: Thing;
  things: Thing[];
  collection: Collection | undefined;
  onClose: () => void;
  onBought: () => void;
  onChange: () => void;
}) {
  const facts = details(thing, collection);
  const expansions = things.filter((t) => t.expansion && t.base === thing.name && t.collection === thing.collection);
  if (expansions.length) facts.push(["Erweiterungen", expansions.map((t) => (t.status === "owned" ? t.name : `${t.name} (gewünscht)`)).join(", ")]);
  return (
    <Dialog title={thing.name} onClose={onClose}>
      <p className="hint">
        {collection?.name} · {thing.status === "owned" ? "hast du" : thing.status === "wanted" ? "auf der Wunschliste" : "vorbestellt"}
      </p>
      {thing.photo && <Picture id={thing.photo} className="big" />}
      {facts.length > 0 && (
        <dl className="facts">
          {facts.map(([name, value]) => (
            <div key={name}>
              <dt>{name}</dt>
              <dd>{value}</dd>
            </div>
          ))}
        </dl>
      )}
      {thing.notes && <p className="notes">{thing.notes}</p>}
      <div className="buttons">
        {open(thing) && (
          <button className="left" onClick={onChange}>
            Ändern
          </button>
        )}
        <button onClick={onClose}>Schliessen</button>
        {thing.status !== "owned" && (
          <button className="primary" onClick={onBought}>
            Gekauft
          </button>
        )}
      </div>
    </Dialog>
  );
}

export function PokemonSheet({ pokemon, onClose, onSet }: { pokemon: Pokemon; onClose: () => void; onSet: (have: boolean) => void }) {
  const [, nr, name, have] = pokemon;
  return (
    <Dialog title={`${name} #${nr}`} onClose={onClose}>
      <p>{owned(pokemon)}</p>
      <div className="buttons">
        {have === 1 && (
          <button className="danger" onClick={() => onSet(false)}>
            Doch nicht
          </button>
        )}
        <button onClick={onClose}>Schliessen</button>
        {have === 0 && (
          <button className="primary" onClick={() => onSet(true)}>
            In den Living Dex
          </button>
        )}
      </div>
    </Dialog>
  );
}

/** A new thing, or name, notes and photo of one that isn't completed on the PC yet. The rest is
 * filled in there. */
export function ThingForm({ collections, thing, name: start, collection: scope, onClose, onSaved }: {
  collections: Collection[];
  thing?: Thing;
  name: string;
  collection: number | null;
  onClose: () => void;
  onSaved?: () => void;
}) {
  const [name, setName] = useState(thing?.name ?? start);
  const [notes, setNotes] = useState(thing?.notes ?? "");
  const [wanted, setWanted] = useState(false);
  const [collection, setCollection] = useState<number | undefined>(() => {
    const id = scope ?? load<number>("collections.last");
    return (collections.find((c) => c.id === id) ?? collections[0])?.id;
  });
  const [file, setFile] = useState<File | null>(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const clean = name.split(/\s+/).filter(Boolean).join(" ");
  async function submit(e: FormEvent) {
    e.preventDefault();
    if (busy || (!thing && collection === undefined)) return;
    setBusy(true);
    let photo: string | null = null;
    try {
      if (file) photo = await keepPhoto(file); // before the rest: without space for it, nothing is saved twice
    } catch (x) {
      setError((x as Error).message);
      return setBusy(false);
    }
    const uid = thing?.uid ?? newId();
    if (thing) {
      const change = { ...(clean !== thing.name ? { name: clean } : {}), ...(notes.trim() !== (thing.notes ?? "") ? { notes: notes.trim() } : {}) };
      if (Object.keys(change).length) area.add({ id: newId(), type: "item.set", uid, ...change });
    } else {
      area.add({ id: newId(), type: "item.add", uid, collection: collection!, name: clean, status: wanted ? "wanted" : "owned", notes: notes.trim() });
      save("collections.last", collection);
    }
    if (photo) area.add({ id: newId(), type: "item.photo", uid, photo });
    onSaved?.();
    onClose();
  }
  return (
    <Dialog title={thing ? "Ändern" : "Neu in den Sammlungen"} onClose={onClose}>
      <form onSubmit={(e) => void submit(e)}>
        <label>
          Name
          <input value={name} onChange={(e) => setName(e.target.value)} autoFocus={!thing} autoComplete="off" maxLength={200} />
        </label>
        {!thing && (
          <>
            <div className="days" role="group" aria-label="Habe ich oder Wunsch">
              <button type="button" aria-pressed={!wanted} onClick={() => setWanted(false)}>
                Habe ich
              </button>
              <button type="button" aria-pressed={wanted} onClick={() => setWanted(true)}>
                Wunsch
              </button>
            </div>
            <label>
              Sammlung
              <select value={collection} onChange={(e) => setCollection(Number(e.target.value))}>
                {collections.map((c) => (
                  <option key={c.id} value={c.id}>
                    {c.name}
                  </option>
                ))}
              </select>
            </label>
          </>
        )}
        <label>
          Notizen (optional)
          <textarea value={notes} onChange={(e) => setNotes(e.target.value)} rows={2} maxLength={2000} />
        </label>
        <div className="photo">
          <p className="hint">{file || thing?.photo ? "Foto" : thing ? "Neues Foto (optional)" : "Foto (optional)"}</p>
          {file ? <Preview file={file} /> : thing?.photo && <Picture id={thing.photo} className="big" />}
          <PhotoSource busy={busy} onFiles={([f]) => setFile(f)} />
        </div>
        {error && <p className="error">{error}</p>}
        <div className="buttons">
          {thing && (
            <button
              type="button"
              className="danger"
              onClick={() => {
                if (!window.confirm(`«${thing.name}» löschen? Der Eintrag verschwindet auch auf dem PC.`)) return;
                area.add({ id: newId(), type: "item.delete", uid: thing.uid });
                onClose();
              }}
            >
              Löschen
            </button>
          )}
          <button type="button" onClick={onClose}>
            Abbrechen
          </button>
          <button className="primary" disabled={!clean || busy}>
            {thing ? "Speichern" : "Hinzufügen"}
          </button>
        </div>
      </form>
    </Dialog>
  );
}

/** A photo just taken; it's only kept when the form is saved. */
function Preview({ file }: { file: File }) {
  const [url, setUrl] = useState<string | null>(null);
  useEffect(() => {
    const made = URL.createObjectURL(file);
    setUrl(made);
    return () => URL.revokeObjectURL(made);
  }, [file]);
  return url ? <img src={url} alt="" className="big" /> : null;
}
