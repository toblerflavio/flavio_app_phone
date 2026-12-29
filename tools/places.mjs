// Makes the lists of zoos and roller coasters from the PC app's (without their coordinates):
//   node tools/places.mjs ../flavio_app/backend/modules/bucket
// The names change with the content, as kept files are never asked for again.
import { createHash } from "node:crypto";
import { mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from "node:fs";

const from = process.argv[2];
const out = new URL("../public/lists/", import.meta.url);
const page = new URL("../index.html", import.meta.url);
mkdirSync(out, { recursive: true });
let html = readFileSync(page, "utf8");
for (const list of ["zoos", "coasters"]) {
  const rows = JSON.parse(readFileSync(`${from}/${list}.json`, "utf8")).map(([id, name, , , iso, town, size]) => [id, name, iso, town, size]);
  const text = `[\n${rows.map((r) => JSON.stringify(r)).join(",\n")}\n]\n`;
  const file = `${list}-${createHash("sha256").update(text).digest("hex").slice(0, 8)}.json`;
  for (const old of readdirSync(out)) if (old.startsWith(`${list}-`)) rmSync(new URL(old, out));
  writeFileSync(new URL(file, out), text);
  html = html.replace(new RegExp(`(data-list="${list}" href=")[^"]*`), `$1./lists/${file}`);
}
writeFileSync(page, html);
