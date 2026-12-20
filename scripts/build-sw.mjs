// Génère out/sw.js après `next build` : met en cache toutes les pages et ressources
// de l'application pour qu'elle s'ouvre même sans connexion Internet.
import { createHash } from "node:crypto";
import { readdirSync, readFileSync, statSync, writeFileSync } from "node:fs";
import { join, relative, sep } from "node:path";

const OUT = "out";
const SKIP = [/\.map$/, /^sw\.js$/, /^_redirects$/, /^_headers$/, /^404\/?/, /^admin\//];

function walk(dir) {
  return readdirSync(dir).flatMap((name) => {
    const p = join(dir, name);
    return statSync(p).isDirectory() ? walk(p) : [p];
  });
}

const hash = createHash("sha256");
const urls = [];
for (const file of walk(OUT).sort()) {
  const rel = relative(OUT, file).split(sep).join("/");
  if (SKIP.some((re) => re.test(rel))) continue;
  hash.update(rel);
  hash.update(readFileSync(file));
  if (rel === "index.html") urls.push("/");
  else if (rel.endsWith("/index.html")) urls.push("/" + rel.slice(0, -"index.html".length));
  else urls.push("/" + rel);
}
const version = hash.digest("hex").slice(0, 12);

const sw = `/* Généré par scripts/build-sw.mjs — ne pas modifier. */
const VERSION = ${JSON.stringify(version)};
const CACHE = "comptable-" + VERSION;
const PRECACHE = ${JSON.stringify(urls)};

self.addEventListener("install", (event) => {
  event.waitUntil(
    caches.open(CACHE).then((cache) =>
      Promise.all(PRECACHE.map((url) => cache.add(new Request(url, { cache: "reload" })).catch(() => undefined))),
    ).then(() => self.skipWaiting()),
  );
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k.startsWith("comptable-") && k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

function pageKey(url) {
  let p = url.pathname;
  if (!p.endsWith("/") && !/\\.[a-z0-9]+$/i.test(p)) p += "/";
  return p;
}

function withTimeout(promise, ms) {
  return new Promise((resolve, reject) => {
    const t = setTimeout(() => reject(new Error("timeout")), ms);
    promise.then((v) => { clearTimeout(t); resolve(v); }, (e) => { clearTimeout(t); reject(e); });
  });
}

const OFFLINE_HTML = '<!doctype html><html lang="fr"><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>Hors ligne</title><body style="font-family:sans-serif;padding:2rem;text-align:center"><h1>Pas de connexion</h1><p>Cette page n\\'a pas encore été ouverte sur cet appareil. Revenez à l\\'accueil ou réessayez quand le réseau revient.</p><p><a href="/app/">Retour à l\\'accueil</a></p></body></html>';

self.addEventListener("fetch", (event) => {
  const req = event.request;
  if (req.method !== "GET") return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase et autres : jamais interceptés

  // Ressources versionnées : cache d'abord.
  if (url.pathname.startsWith("/_next/static/")) {
    event.respondWith(
      caches.match(req).then((hit) => hit || fetch(req).then((res) => {
        if (res.ok) { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })),
    );
    return;
  }

  // Pages : réseau d'abord (version à jour), copie locale si pas de réseau ou réseau trop lent.
  if (req.mode === "navigate") {
    const key = pageKey(url);
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(key);
      try {
        const res = await withTimeout(fetch(req), cached ? 4000 : 15000);
        if (res.ok) cache.put(key, res.clone());
        return res;
      } catch {
        return cached || new Response(OFFLINE_HTML, { headers: { "Content-Type": "text/html; charset=utf-8" } });
      }
    })());
    return;
  }

  // Le reste (données de navigation, images, wasm) : réseau d'abord, copie locale sinon.
  event.respondWith(
    fetch(req)
      .then((res) => {
        if (res.ok && res.type === "basic") { const copy = res.clone(); caches.open(CACHE).then((c) => c.put(req, copy)); }
        return res;
      })
      .catch(() => caches.match(req).then((hit) => hit || caches.match(req, { ignoreSearch: true })).then((hit) => hit || Response.error())),
  );
});
`;

writeFileSync(join(OUT, "sw.js"), sw);
console.log(`Service worker : ${urls.length} fichiers en cache, version ${version}`);
