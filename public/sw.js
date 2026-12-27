// Keeps the app's own files on the phone, so it opens without reception. No data goes in here.
// Online the newest version is loaded; without a quick answer the kept one opens.
const CACHE = "flavio-app-phone";
const HOME = new URL("./", self.location).href;
const ANY = { ignoreVary: true }; // servers say "Vary: Origin", which would hide kept files

/** Keeps a page together with the files it needs: never a page whose files are missing. */
async function keep(response) {
  const html = await response.clone().text();
  const files = [...html.matchAll(/(?:src|href)="(\.\/[^"]+)"/g)].map((m) => new URL(m[1], HOME).href);
  const cache = await caches.open(CACHE);
  await Promise.all(files.map(async (f) => (await cache.match(f, ANY)) || cache.add(f)));
  await cache.put(HOME, response);
  for (const old of await cache.keys()) if (old.url !== HOME && !files.includes(old.url)) await cache.delete(old);
}

self.addEventListener("install", (e) => {
  self.skipWaiting();
  e.waitUntil(fetch(HOME, { cache: "no-cache" }).then((r) => (r.ok ? keep(r) : Promise.reject(new Error("offline")))));
});
self.addEventListener("activate", (e) => e.waitUntil(self.clients.claim()));

self.addEventListener("fetch", (e) => {
  const { request } = e;
  if (request.method !== "GET" || !request.url.startsWith(HOME)) return;
  if (request.mode === "navigate") {
    const fresh = fetch(HOME, { cache: "no-cache" }).then(async (r) => {
      if (!r.ok) throw new Error("no page");
      await keep(r.clone());
      return r;
    });
    e.waitUntil(fresh.catch(() => undefined));
    const slow = new Promise((ok) => setTimeout(ok, 2500)).then(() => caches.match(HOME, ANY)).then((r) => r || fresh);
    e.respondWith(Promise.race([fresh, slow]).catch(() => caches.match(HOME, ANY).then((r) => r || Response.error())));
  } else e.respondWith(caches.match(request, ANY).then((r) => r || fetch(request)));
});
