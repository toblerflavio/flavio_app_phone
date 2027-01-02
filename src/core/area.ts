/** One area of the app (e.g. shopping): what the PC sent last, plus the changes made here that the
 * PC hasn't confirmed yet. Everything is kept on the phone first, so it works without reception. */
import { decrypt, encrypt } from "./crypto.ts";
import { checksum, read, withFiles, write } from "./drive.ts";
import { load, save } from "./store.ts";

export interface Change {
  id: string;
  type: string;
  photo?: string; // the id of a photo it brings (photos.ts)
}
export interface Applied {
  applied: string[]; // changes the PC has taken over
}

export class Area<S extends Applied, C extends Change> {
  readonly id: string;
  state: S | null = null;
  pending: C[] = [];
  private listeners = new Set<() => void>();
  onChange: () => void = () => undefined; // something to send

  constructor(id: string) {
    this.id = id;
    this.reload();
  }
  reload(): void {
    this.state = load<S>(`${this.id}.state`);
    this.pending = load<C[]>(`${this.id}.pending`) ?? [];
    this.tell();
  }
  subscribe = (f: () => void) => {
    this.listeners.add(f);
    return () => void this.listeners.delete(f);
  };
  private version = 0;
  snapshot = () => this.version;
  private tell(): void {
    this.version++;
    this.listeners.forEach((f) => f());
  }

  add(...changes: C[]): void {
    this.pending = [...this.pending, ...changes];
    save(`${this.id}.pending`, this.pending);
    this.tell();
    this.onChange();
  }
  /** Takes back a change; the PC may have it already, so another one has to undo it there. */
  replace(id: string, undo: C): void {
    this.pending = this.pending.filter((c) => c.id !== id);
    this.add(undo);
  }
  private receive(state: S): void {
    const applied = new Set(state.applied);
    const left = this.pending.filter((c) => !applied.has(c.id));
    if (left.length === this.pending.length && JSON.stringify(state) === JSON.stringify(this.state)) return;
    this.state = state;
    this.pending = left;
    save(`${this.id}.state`, state);
    save(`${this.id}.pending`, left);
    this.tell();
  }

  /** Reads the PC's file, then writes what is still open. Each side writes only its own file. */
  async sync(key: string): Promise<void> {
    const pc = `${this.id}_pc.json`;
    const phone = `${this.id}_phone.json`;
    await withFiles([pc, phone], async (ids) => {
      const sum = await checksum(ids[pc]);
      const seen = sum && `${ids[pc]} ${key} ${sum}`;
      if (!seen || load<string>(`${this.id}.seen`) !== seen) {
        const state = await decrypt<S>(key, pc, await read(ids[pc]));
        if (state) this.receive(state);
        save(`${this.id}.seen`, seen);
      }
      const now = `${ids[phone]} ${key} ${this.pending.map((c) => c.id).join()}`;
      if (load<string>(`${this.id}.sent`) === now) return;
      await write(ids[phone], await encrypt(key, phone, { changes: this.pending }));
      save(`${this.id}.sent`, now);
    });
  }
}
