import assert from "node:assert/strict";
import { test } from "node:test";
import { details, findPokemon, findThings, line, missing, open, owned, view, type Collection, type State, type Thing } from "../src/collections/logic.ts";

const GAMES: Collection = { id: 1, name: "Videospiele", icon: null, kind: "games", fields: [] };
const BOARD: Collection = { id: 2, name: "Brettspiele", icon: null, kind: "boardgames", fields: [{ id: "f1", name: "Spieler ab" }, { id: "f2", name: "Spieler bis" }, { id: "f3", name: "Dauer (Min.)" }] };
const STATUES: Collection = { id: 3, name: "Statuen", icon: null, kind: "statues", fields: [{ id: "f1", name: "Standort" }, { id: "f2", name: "Reihe" }] };
const thing = (uid: string, collection: number, x: Partial<Thing> = {}): Thing => ({ uid, collection, name: uid, status: "owned", ...x });
const STATE: State = {
  applied: [],
  collections: [GAMES, BOARD, STATUES],
  items: [
    thing("Zelda", 1, { platforms: [["Switch", "physical"], ["PC", "digital"]] }),
    thing("Klong!", 2, { fields: { f1: 2, f2: 4, f3: 60 } }),
    thing("Katakomben", 2, { expansion: true, base: "Klong!" }),
    thing("Lux", 3, { fields: { f1: "Regal", f2: "League of Legends" } }),
    thing("Fiora", 3, { status: "preordered", notes: "Infinity" }),
  ],
  pokemon: { name: "HOME", list: [["charizard", 6, "Glurak", 1, 0, 2], ["pidgey", 16, "Taubsi", 0, 0, 0], ["flabebe", 669, "Flabébé", 1, 1, 0], ["pikachu-cap", 25, "Pikachu (Kappe)", null, 1, 0]] },
};
const names = (list: Thing[]) => list.map((t) => `${t.name}${t.status === "owned" ? "" : ` ${t.status}`}`).join();

test("the PC's things with the changes made here", () => {
  const v = view(STATE, [
    { id: "1", type: "item.add", uid: "neu", collection: 2, name: "Dark Deeds", status: "wanted", notes: "" },
    { id: "2", type: "item.set", uid: "neu", name: "Dark Deeds!", notes: "Galaxus" },
    { id: "3", type: "item.photo", uid: "neu", photo: "p" },
    { id: "4", type: "item.set", uid: "Fiora", status: "owned" },
    { id: "5", type: "item.delete", uid: "Zelda" }, // completed on the PC: stays
    { id: "6", type: "item.set", uid: "gone", name: "x" },
  ]);
  assert.equal(names(v.things), "Dark Deeds! wanted,Fiora,Katakomben,Klong!,Lux,Zelda");
  assert.deepEqual([v.things[0].notes, v.things[0].photo, open(v.things[0]), open(v.things[1]), open(v.things[5])], ["Galaxus", "p", true, true, false]);
  assert.equal(STATE.items[4].status, "preordered"); // the PC's things stay as they are
  const undone = view(STATE, [{ id: "1", type: "item.set", uid: "Fiora", status: "owned" }, { id: "2", type: "item.set", uid: "Fiora", status: "preordered" }, { id: "3", type: "item.delete", uid: "Fiora" }]);
  assert.equal(names(undone.things), "Katakomben,Klong!,Lux,Zelda");
  assert.deepEqual(view(null, []), { collections: [], things: [], dex: null });
});
test("search finds names, platforms, fields and notes", () => {
  const find = (q: string) => names(findThings(view(STATE, []).things, STATE.collections, q));
  assert.equal(find("ZEL"), "Zelda");
  assert.equal(find("switch zelda"), "Zelda");
  assert.equal(find("klong"), "Klong!,Katakomben"); // its name starts with it: first
  assert.equal(find("league"), "Lux");
  assert.equal(find("infinity"), "Fiora preordered");
  assert.equal(find("catan"), "");
});
test("one line and all details of a thing", () => {
  const of = (uid: string) => STATE.items.find((t) => t.uid === uid)!;
  assert.equal(line(of("Zelda"), GAMES), "Switch, PC (digital)");
  assert.equal(line(of("Klong!"), BOARD), "2–4 Spieler · 60 Min.");
  assert.equal(line(thing("x", 2, { fields: { f1: 1, f2: 1 } }), BOARD), "1 Spieler");
  assert.equal(line(of("Katakomben"), BOARD), "Erweiterung zu Klong!");
  assert.equal(line(of("Lux"), STATUES), "Regal · League of Legends");
  assert.deepEqual(details({ ...of("Lux"), quantity: 2 }, STATUES), [["Standort", "Regal"], ["Reihe", "League of Legends"], ["Anzahl", "2"]]);
});
test("the living dex", () => {
  const dex = view(STATE, [{ id: "1", type: "pokemon.set", key: "charizard", have: false }, { id: "2", type: "pokemon.set", key: "pikachu-cap", have: true }]).dex!;
  const keys = (list: { 0: string }[]) => list.map((p) => p[0]).join();
  assert.equal(keys(missing(dex)), "charizard,pidgey");
  assert.equal(dex.list[3][3], null); // has no place
  assert.equal(keys(findPokemon(dex.list, "flabebe")), "flabebe");
  assert.equal(keys(findPokemon(dex.list, "#6")), "charizard");
  assert.deepEqual(STATE.pokemon!.list.map(owned), ["im Living Dex · 2 Shiny", "fehlt im Living Dex", "im Living Dex · 1 weitere", "1 ausserhalb"]);
});
