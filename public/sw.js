const CACHE = 'consol-v1';
const CACHE_PREFIX = 'consol-';

const SCOPE = self.registration.scope;
const INDEX = new URL('./index.html', SCOPE).href;
const ASSETS = new URL('./assets/', SCOPE).href;

/** Adres bez parametrów, żeby `./?source=pwa` też było stroną aplikacji. */
function plainUrl(address) {
  const { origin, pathname } = new URL(address);
  return origin + pathname;
}

function assetUrls(html) {
  return [...html.matchAll(/(?:src|href)="(\.\/assets\/[^"]+)"/g)].map(([, path]) =>
    plainUrl(new URL(path, SCOPE)),
  );
}

async function readCache(url) {
  try {
    const cache = await caches.open(CACHE);
    return await cache.match(url, { ignoreVary: true });
  } catch {
    return undefined;
  }
}

/** Kolejność jest ważna: HTML trafia do cache dopiero, gdy są w nim wszystkie jego pliki. */
async function writeShell(response) {
  const page = response.clone();
  const assets = assetUrls(await response.text());
  const cache = await caches.open(CACHE);

  await Promise.all(
    assets.map(async (url) => {
      if (await cache.match(url, { ignoreVary: true })) return;
      const asset = await fetch(url);
      if (!asset.ok) throw new Error(`${url}: HTTP ${asset.status}`);
      await cache.put(url, asset);
    }),
  );
  await cache.put(INDEX, page);
  for (const { url } of await cache.keys()) {
    if (url.startsWith(ASSETS) && !assets.includes(plainUrl(url))) {
      await cache.delete(url, { ignoreVary: true });
    }
  }
}

let lastWrite = Promise.resolve();

/** Zapisy idą po kolei: dwa okna z różnymi wersjami usunęłyby sobie nawzajem pliki. */
function saveShell(response) {
  const write = lastWrite.then(() => writeShell(response));
  lastWrite = write.catch(() => {});
  return write;
}

async function install() {
  const response = await fetch(INDEX, { cache: 'no-cache' });
  if (!response.ok) throw new Error(`${INDEX}: HTTP ${response.status}`);
  await saveShell(response);
  await self.skipWaiting();
}

/** Domena jest wspólna z innymi aplikacjami, więc usuwamy tylko własne stare cache. */
async function activate() {
  const names = await caches.keys();
  await Promise.all(
    names
      .filter((name) => name.startsWith(CACHE_PREFIX) && name !== CACHE)
      .map((name) => caches.delete(name)),
  );
  await self.clients.claim();
}

function handleNavigation(event) {
  const network = fetch(event.request);
  // Klon powstaje, zanim okno zacznie czytać odpowiedź.
  const copy = network.then((response) => (response.ok ? response.clone() : null));
  event.respondWith(
    network.catch(async (error) => {
      const cached = await readCache(INDEX);
      if (cached) return cached;
      throw error;
    }),
  );
  event.waitUntil(copy.then((response) => response && saveShell(response)).catch(() => {}));
}

async function saveAsset(url, response) {
  const cache = await caches.open(CACHE);
  await cache.put(url, response);
}

async function assetResponse(event, url) {
  const cached = await readCache(url);
  if (cached) return cached;
  const response = await fetch(event.request);
  if (response.ok) {
    event.waitUntil(saveAsset(url, response.clone()).catch(() => {}));
  }
  return response;
}

self.addEventListener('install', (event) => event.waitUntil(install()));
self.addEventListener('activate', (event) => event.waitUntil(activate()));
self.addEventListener('fetch', (event) => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = plainUrl(request.url);
  if (request.mode === 'navigate') {
    if (url === SCOPE || url === INDEX) handleNavigation(event);
  } else if (url.startsWith(ASSETS)) {
    event.respondWith(assetResponse(event, url));
  }
});
