import { useEffect, useState, type FormEvent } from "react";
import { useOpenChanges } from "./areas.ts";
import { Bucket } from "./bucket/Bucket.tsx";
import { dropToken, login } from "./core/auth.ts";
import { keyBytes } from "./core/crypto.ts";
import { dropPhotos } from "./core/photos.ts";
import { Dialog } from "./core/Dialog.tsx";
import { clearAll, load, save } from "./core/store.ts";
import { sync, useStatus } from "./core/sync.ts";
import { Shopping } from "./shopping/Shopping.tsx";
import { Today } from "./today/Today.tsx";

const TABS = [
  { id: "today", name: "Plan", page: Today },
  { id: "shopping", name: "Einkauf", page: Shopping },
  { id: "bucket", name: "Bucketlist", page: Bucket },
];

export function App() {
  const [key, setKey] = useState(() => load<string>("key"));
  const [settings, setSettings] = useState(false);
  const [tab, setTab] = useState(() => load<string>("tab"));
  const { id, name, page: Page } = TABS.find((t) => t.id === tab) ?? TABS[0];
  const s = useStatus();
  function open(to: string) {
    save("tab", to);
    setTab(to);
    window.scrollTo(0, 0);
  }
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
      <Page />
      <nav>
        {TABS.map((t) => (
          <button key={t.id} aria-current={t.id === id ? "page" : undefined} onClick={() => open(t.id)}>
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
        {s.at ? ago(s.at, Math.max(now, s.at)) : "noch nie"}
        {open > 0 && ` · ${open} offen`}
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
