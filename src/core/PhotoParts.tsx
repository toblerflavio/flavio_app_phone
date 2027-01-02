import { useEffect, useRef, useState } from "react";
import { photoBlob } from "./photos.ts";

/** A photo that isn't on the PC yet. */
export function Picture({ id, className }: { id: string; className?: string }) {
  const [url, setUrl] = useState<string | null | undefined>(); // null: it isn't here any more
  useEffect(() => {
    let made: string | null = null;
    let gone = false;
    photoBlob(id)
      .catch(() => null)
      .then((b) => {
        if (gone) return;
        made = b && URL.createObjectURL(b);
        setUrl(made);
      });
    return () => {
      gone = true;
      if (made) URL.revokeObjectURL(made);
    };
  }, [id]);
  if (url === null) return <span>Foto fehlt</span>;
  return url ? <img src={url} alt="" className={className} /> : null;
}

/** Camera and gallery are two buttons: with one for both, some phones only offer the gallery. */
export function PhotoSource({ multiple, busy, onFiles }: { multiple?: boolean; busy?: boolean; onFiles: (files: File[]) => void }) {
  const camera = useRef<HTMLInputElement>(null);
  const gallery = useRef<HTMLInputElement>(null);
  function take(input: HTMLInputElement) {
    const files = [...(input.files ?? [])];
    input.value = "";
    if (files.length) onFiles(files);
  }
  return (
    <>
      <input ref={camera} type="file" accept="image/*" capture="environment" hidden onChange={(e) => take(e.currentTarget)} />
      <input ref={gallery} type="file" accept="image/*" multiple={multiple} hidden onChange={(e) => take(e.currentTarget)} />
      <div className="sources">
        <button type="button" className={multiple ? "primary" : ""} disabled={busy} onClick={() => camera.current?.click()}>
          Kamera
        </button>
        <button type="button" disabled={busy} onClick={() => gallery.current?.click()}>
          Galerie
        </button>
      </div>
    </>
  );
}
