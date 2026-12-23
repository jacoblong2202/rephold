// Service worker: lets the app open with no signal. It keeps the app's own pages and
// files, never anyone's data. The pages are the same for everyone; what someone has
// logged is kept separately by the app itself and removed when they sign out.
const VERSION = "v3";
const PAGES = `rephold-pages-${VERSION}`;
const FILES = `rephold-files-${VERSION}`;
const OFFLINE_URL = "/offline.html";
/** The screens worth having in a gym with no signal. */
const ROUTES = ["/", "/training", "/training/session", "/diet", "/habits", "/weight", "/progress", "/settings"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((cache) => cache.add(OFFLINE_URL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== FILES).map((k) => caches.delete(k))))
      .then(() => self.clients.claim()),
  );
});

/** Built files have a fingerprint in their name, so a kept copy is never out of date. */
const isBuiltFile = (url) => url.origin === self.location.origin && url.pathname.startsWith("/_next/static/");

/** Keeps every screen, and every file those screens mention. Files from an older build are dropped. */
async function keepApp() {
  const pages = await caches.open(PAGES);
  const files = await caches.open(FILES);
  const wanted = new Set();
  let complete = true;
  for (const route of ROUTES) {
    const response = await fetch(route, { credentials: "same-origin" }).catch(() => null);
    // A redirect means signed out: that isn't the screen that was asked for.
    if (!response || !response.ok || response.redirected) {
      complete = false;
      continue;
    }
    const html = await response.clone().text();
    for (const [path] of html.matchAll(/\/_next\/static\/[\w./~%@()[\]-]+\.(?:js|css|woff2)/g)) wanted.add(path);
    await pages.put(route, response);
  }
  await Promise.all(
    [...wanted].map(async (path) => {
      if (await files.match(path)) return;
      const response = await fetch(path).catch(() => null);
      if (response && response.ok) await files.put(path, response);
      else complete = false;
    }),
  );
  // Fonts are named in the stylesheets rather than the pages.
  for (const path of [...wanted].filter((p) => p.endsWith(".css"))) {
    const sheet = await files.match(path);
    const css = sheet ? await sheet.text() : "";
    for (const [, name] of css.matchAll(/url\(["']?([^"')]+\.woff2)["']?\)/g)) {
      const url = new URL(name, new URL(path, self.location.origin));
      wanted.add(url.pathname);
      if (await files.match(url.pathname)) continue;
      const response = await fetch(url).catch(() => null);
      if (response && response.ok) await files.put(url.pathname, response);
    }
  }
  if (!complete) return;
  for (const request of await files.keys()) {
    if (!wanted.has(new URL(request.url).pathname)) await files.delete(request);
  }
}

self.addEventListener("message", (event) => {
  if (event.data === "keep-app") event.waitUntil(keepApp());
});

self.addEventListener("fetch", (event) => {
  const { request } = event;
  if (request.method !== "GET") return;
  const url = new URL(request.url);

  if (isBuiltFile(url)) {
    event.respondWith(caches.match(request, { ignoreVary: true }).then((kept) => kept || fetch(request)));
    return;
  }

  // Pages come from the network when there is one, else the kept copy, else a plain note.
  if (request.mode === "navigate") {
    event.respondWith(
      fetch(request).catch(
        async () =>
          (await caches.match(url.pathname, { ignoreSearch: true, ignoreVary: true })) ||
          (await caches.match(OFFLINE_URL)),
      ),
    );
  }
});
