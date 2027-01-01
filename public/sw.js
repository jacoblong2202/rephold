// Service worker: lets the app open with no signal. It keeps the app's own pages and
// files, never anyone's data. The pages are the same for everyone; what someone has
// logged is kept separately by the app itself and removed when they sign out.
const VERSION = "v6";
const PAGES = `rephold-pages-${VERSION}`;
const FILES = `rephold-files-${VERSION}`;
// The 3D exercise demos someone has opened, and the player that draws them. Neither is named
// in a page, so they are kept as they are used. Not tied to VERSION: the demo files never change.
const DEMOS = "rephold-demos-v1";
const LAZY = "rephold-lazy";
const LAZY_LIMIT = 24;
const OFFLINE_URL = "/offline.html";
/** How long a page may take to arrive before the kept copy is shown in its place. */
const SLOW_MS = 3000;
/** The screens worth having in a gym with no signal. */
const ROUTES = ["/", "/plan", "/training", "/training/session", "/diet", "/habits", "/weight", "/progress", "/social", "/settings", "/milestones", "/coach"];

self.addEventListener("install", (event) => {
  event.waitUntil(caches.open(PAGES).then((cache) => cache.add(OFFLINE_URL)));
  self.skipWaiting();
});

self.addEventListener("activate", (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== PAGES && k !== FILES && k !== DEMOS && k !== LAZY).map((k) => caches.delete(k))))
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

/** The kept copy, else the network, keeping what comes back. */
async function keptOrFetched(request, cacheName, limit) {
  const kept = await caches.match(request, { ignoreVary: true });
  if (kept) return kept;
  const response = await fetch(request);
  if (response.ok && response.status === 200) {
    const copy = response.clone();
    caches
      .open(cacheName)
      .then(async (cache) => {
        await cache.put(request, copy);
        if (!limit) return;
        // Code from older builds is dropped, oldest first.
        const keys = await cache.keys();
        await Promise.all(keys.slice(0, Math.max(0, keys.length - limit)).map((k) => cache.delete(k)));
      })
      .catch(() => {});
  }
  return response;
}

/**
 * A page from the network when it answers in time, else the kept copy, else a plain note.
 * A connection that stalls without failing would otherwise leave the app on its splash.
 */
async function page(request, url) {
  const kept = () => caches.match(url.pathname, { ignoreSearch: true, ignoreVary: true });
  const live = fetch(request);
  try {
    const first = await Promise.race([live, new Promise((resolve) => setTimeout(resolve, SLOW_MS))]);
    if (first) return first;
    const copy = await kept();
    if (copy) {
      live.catch(() => {});
      return copy;
    }
    // Nothing kept for this page, so the slow answer is still the best one.
    return await live;
  } catch {
    return (await kept()) || (await caches.match(OFFLINE_URL));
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
    // Code that loads later, such as the demo player, is kept the first time it is used.
    event.respondWith(keptOrFetched(request, LAZY, LAZY_LIMIT));
    return;
  }

  if (url.origin === self.location.origin && url.pathname.startsWith("/demos/v1/")) {
    event.respondWith(keptOrFetched(request, DEMOS));
    return;
  }

  if (request.mode === "navigate") {
    event.respondWith(page(request, url));
  }
});
