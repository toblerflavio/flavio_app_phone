import assert from "node:assert/strict";
import { test } from "node:test";
import { decrypt, encrypt, keyBytes, WrongKey } from "../src/core/crypto.ts";
import { matches, view, type State } from "../src/shopping/logic.ts";

const KEY = "ABCD EFGH IJKL MNOP QRST UVWX Y4";
// made with backend/hub/phone.py in flavio_app
const FROM_PC = '{"v": 1, "iv": "/jdNbR8pJO9poHA/", "data": "RO4r6WkkGgvxG75v0A+JIfx0+5Z/ag+flZXS5CbrkAk="}';

test("reads what the PC encrypted", async () => {
  assert.deepEqual(await decrypt("abcdefghijklmnopqrstuvwxy4", "shopping_pc.json", FROM_PC), { x: "Rüebli" });
  await assert.rejects(decrypt(KEY, "shopping_phone.json", FROM_PC), WrongKey);
  await assert.rejects(decrypt("B" + KEY.slice(1), "shopping_pc.json", FROM_PC), WrongKey);
});
test("encrypts, and takes an empty file as nothing", async () => {
  assert.deepEqual(await decrypt(KEY, "a", await encrypt(KEY, "a", [1, "ä"])), [1, "ä"]);
  assert.equal(await decrypt(KEY, "a", "{}"), null);
  assert.equal(keyBytes("ABCD 1111"), null);
});

const item = (uid: string, text: string, done = false) => ({ uid, text, name: text, amount: "", done, recipes: [] });
const STATE: State = { applied: [], known: [], lists: [{ uid: "m", name: "Migros", day: null, items: [item("a", "Brot"), item("b", "Milch")] }, { uid: "c", name: "Coop", day: null, items: [] }] };
const show = (lists: ReturnType<typeof view>) => lists.map((l) => `${l.name}: ${l.items.map((i) => (i.done ? "x" : "") + i.text).join()}`);

test("shows the PC's lists with the changes made here", () => {
  const seen = view(STATE, [
    { id: "1", type: "item.set", uid: "a", done: true },
    { id: "2", type: "item.add", uid: "n", list: "m", text: "Eier" },
    { id: "3", type: "item.set", uid: "n", text: "6 Eier" },
    { id: "4", type: "item.set", uid: "b", list: "c" },
    { id: "5", type: "list.add", uid: "l", name: "Landi", day: null },
    { id: "6", type: "item.add", uid: "o", list: "l", text: "Erde" },
    { id: "7", type: "item.delete", uid: "o" },
    { id: "8", type: "item.set", uid: "gone", done: true },
  ]);
  assert.deepEqual(show(seen), ["Migros: 6 Eier,xBrot", "Coop: Milch", "Landi: "]);
  assert.deepEqual(show(view(STATE, [])), ["Migros: Brot,Milch", "Coop: "]); // the PC's lists stay as they are
  assert.deepEqual(view(null, []), []);
});
test("shows a changed and a deleted list", () => {
  const seen = view(STATE, [
    { id: "1", type: "list.set", uid: "m", day: "2026-12-31" },
    { id: "2", type: "list.set", uid: "m", name: "Migros City" },
    { id: "3", type: "list.delete", uid: "c" },
  ]);
  assert.deepEqual(seen.map((l) => [l.name, l.day, l.items.length]), [["Migros City", "2026-12-31", 2]]);
  assert.equal(view(STATE, [{ id: "1", type: "list.set", uid: "m", day: "2026-12-31" }, { id: "2", type: "list.set", uid: "m", day: null }])[0].day, null);
});
test("suggests few and fitting things", () => {
  const known = ["Scharfer Salami", "Salami", "Milch", "Brot"];
  assert.deepEqual(matches("sal", known, []), ["Salami", "Scharfer Salami"]);
  assert.deepEqual(matches("2 mi", known, []), ["2 Milch"]);
  assert.deepEqual(matches("bro", known, [item("a", "Brot")]), []);
  assert.deepEqual(matches("", known, []), []);
});
