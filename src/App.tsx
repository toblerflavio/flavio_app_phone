import { useEffect, useState, type FormEvent } from "react";
import { useOpenChanges } from "./areas.ts";
import { Bucket } from "./bucket/Bucket.tsx";
import { Collections } from "./collections/Collections.tsx";
import { dropToken, login } from "./core/auth.ts";
import { keyBytes } from "./core/crypto.ts";
import { dropPhotos } from "./core/photos.ts";
import { Dialog } from "./core/Dialog.tsx";
import { clearAll, load, save } from "./core/store.ts";
import { sync, useStatus } from "./core/sync.ts";
import { useTab } from "./core/tab.ts";
import { Shopping } from "./shopping/Shopping.tsx";
import { Today } from "./today/Today.tsx";

const TABS = [
  { id: "today", name: "Plan", page: Today, icon: "M4 6h16v14H4zM4 10h16M8 3v4M16 3v4M9 15l2 2 4-4" },
  { id: "shopping", name: "Einkauf", page: Shopping, icon: "M3 4h3l2 11h10l2-8H7M10 19h.01M17 19h.01" },
  { id: "bucket", name: "Bucketlist", page: Bucket, icon: "M6 21V4M6 5h12l-3 4 3 4H6" },
  { id: "collections", name: "Sammlungen", page: Collections, icon: "M4 4h16v5H4zM6 9v11h12V9M10 13h4" },
];

export function App() {
  const [key, setKey] = useState(() => load<string>("key"));
  const [settings, setSettings] = useState(false);
  const { tab: id, visit, open } = useTab(TABS.map((t) => t.id));
  const { name, page: Page } = TABS.find((t) => t.id === id)!;
  const s = useStatus();
  function saveKey(k: string) {
    save("key", k);
    setKey(k);
    void sync();
  }
  if (!key)
    return (
      <main className="setup">
        <h1>Flavio App</h1>
        <p>Öffne auf dem PC die Seite «Daten» und schalte dort die Handy-App ein. Gib dann den Schlüssel hier ein.</p>
        <KeyForm onSave={saveKey} />
      </main>
    );
  return (
    <>
      <header>
        <h1>{name}</h1>
        <SyncButton />
        <button className="icon" onClick={() => setSettings(true)} aria-label="Einstellungen">
          ⋮
        </button>
      </header>
      {s.error && <p className="notice">{s.error}</p>}
      <Page key={`${id} ${visit}`} />
      <nav>
        {TABS.map((t) => (
          <button key={t.id} aria-current={t.id === id ? "page" : undefined} onClick={() => open(t.id)}>
            <svg viewBox="0 0 24 24" aria-hidden="true">
              <path d={t.icon} />
            </svg>
            {t.name}
          </button>
        ))}
      </nav>
      {settings && <Settings onClose={() => setSettings(false)} onSave={saveKey} />}
    </>
  );
}

function ago(at: number, now: number): string {
  const min = Math.floor((now - at) / 60000);
  if (min < 1) return "gerade eben";
  if (min < 60) return `vor ${min} Min.`;
  return new Date(at).toLocaleString("de-CH", { day: "numeric", month: "numeric", hour: "2-digit", minute: "2-digit" });
}

function SyncButton() {
  const s = useStatus();
  const [now, setNow] = useState(Date.now());
  useEffect(() => {
    const timer = setInterval(() => setNow(Date.now()), 20000);
    return () => clearInterval(timer);
  }, []);
  const open = useOpenChanges();
  return (
    <button className={`sync ${s.login ? "primary" : ""}`} onClick={() => (s.login ? login() : void sync())} disabled={s.busy}>
      {s.login ? "Anmelden" : "Abgleichen"}
      <small>
        {open > 0 ? `${open} offen` : s.at ? ago(s.at, Math.max(now, s.at)) : "noch nie"}
      </small>
    </button>
  );
}

function KeyForm({ onSave }: { onSave: (key: string) => void }) {
  const [text, setText] = useState("");
  const length = text.replace(/[\s-]/g, "").length;
  const good = keyBytes(text) !== null;
  return (
    <form
      onSubmit={(e: FormEvent) => {
        e.preventDefault();
        onSave(text.replace(/[\s-]/g, "").toUpperCase());
      }}
    >
      <label>
        Schlüssel
        <input className="key" value={text} onChange={(e) => setText(e.target.value)} autoComplete="off" autoCapitalize="characters" spellCheck={false} />
      </label>
      <p className="hint">{length} von 26 Zeichen. Gross oder klein und Abstände spielen keine Rolle.</p>
      {length >= 26 && !good && <p className="error">Das stimmt noch nicht. 0, 1, 8 und 9 kommen im Schlüssel nie vor.</p>}
      <div className="buttons">
        <button className="primary" disabled={!good}>
          Speichern
        </button>
      </div>
    </form>
  );
}

function Settings({ onClose, onSave }: { onClose: () => void; onSave: (key: string) => void }) {
  const open = useOpenChanges();
  return (
    <Dialog title="Einstellungen" onClose={onClose}>
      <p className="hint">Änderungen vom Handy kommen auf dem PC an, sobald die App dort läuft.{open > 0 && ` Noch nicht bestätigt: ${open}.`}</p>
      <h3>Neuer Schlüssel</h3>
      <KeyForm
        onSave={(k) => {
          onSave(k);
          onClose();
        }}
      />
      <h3>Dieses Handy</h3>
      <div className="buttons">
        <button
          className="danger"
          onClick={async () => {
            const lost = open > 0 ? ` ${open} Änderungen sind noch nicht auf dem PC und gehen verloren.` : "";
            if (!window.confirm(`Schlüssel, Anmeldung und alle Daten von diesem Handy löschen?${lost} Die Daten auf dem PC bleiben.`)) return;
            dropToken();
            clearAll();
            await dropPhotos().catch(() => undefined);
            location.reload();
          }}
        >
          Alles löschen
        </button>
        <button onClick={onClose}>Schliessen</button>
      </div>
    </Dialog>
  );
}
