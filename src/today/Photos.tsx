import { useState } from "react";
import { Dialog } from "../core/Dialog.tsx";
import { Picture, PhotoSource } from "../core/PhotoParts.tsx";
import { keepPhoto } from "../core/photos.ts";
import { newId } from "../core/store.ts";
import { plan } from "./area.ts";
import type { Meal, PhotoChange } from "./logic.ts";

/** The photo button of a meal, and its photos the PC doesn't have yet. */
export function Photos({ day, meal, name, waiting }: { day: string; meal: Meal; name: string; waiting: PhotoChange[] }) {
  const [adding, setAdding] = useState(false);
  const [shown, setShown] = useState<PhotoChange | null>(null);
  return (
    <>
      <button className="camera" onClick={() => setAdding(true)} aria-label={`${name}: Foto hinzufügen`}>
        <svg viewBox="0 0 24 24" aria-hidden="true">
          <path d="M3 8h4l2-3h6l2 3h4v11H3z" />
          <circle cx="12" cy="13" r="3.5" />
        </svg>
      </button>
      {waiting.length > 0 && (
        <div className="thumbs">
          {waiting.map((c) => (
            <button key={c.id} onClick={() => setShown(c)} aria-label={`${name}: Foto ansehen`}>
              <Picture id={c.photo} />
            </button>
          ))}
        </div>
      )}
      {adding && <AddPhoto day={day} meal={meal} name={name} onClose={() => setAdding(false)} />}
      {shown && (
        <Dialog title={name} onClose={() => setShown(null)}>
          <Picture id={shown.photo} className="big" />
          <p className="hint">Noch nicht auf dem PC.</p>
          <div className="buttons">
            <button
              className="danger"
              onClick={() => {
                // confirmed meanwhile: it's on the PC and stays there
                if (plan.pending.some((c) => c.id === shown.id)) plan.replace(shown.id, { id: newId(), type: "meal.photo.delete", uid: shown.photo });
                setShown(null);
              }}
            >
              Löschen
            </button>
            <button onClick={() => setShown(null)}>Schliessen</button>
          </div>
        </Dialog>
      )}
    </>
  );
}

function AddPhoto({ day, meal, name, onClose }: { day: string; meal: Meal; name: string; onClose: () => void }) {
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string | null>(null);
  async function take(files: File[]) {
    setBusy(true);
    setError(null);
    let failed: string | null = null;
    for (const f of files) {
      try {
        plan.add({ id: newId(), type: "meal.photo", date: day, meal, photo: await keepPhoto(f) });
      } catch (e) {
        failed = (e as Error).message;
      }
    }
    setBusy(false);
    if (failed) setError(failed);
    else onClose();
  }
  return (
    <Dialog title={`Foto: ${name}`} onClose={onClose}>
      <PhotoSource multiple busy={busy} onFiles={(files) => void take(files)} />
      {busy && <p className="hint">Wird gespeichert …</p>}
      {error && <p className="error">{error}</p>}
    </Dialog>
  );
}
