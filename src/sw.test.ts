import { beforeEach, describe, expect, it } from 'vitest';
import swSource from '../public/sw.js?raw';

const SCOPE = 'https://kokkerstar.github.io/Consol/';
const INDEX = `${SCOPE}index.html`;
const asset = (name: string) => `${SCOPE}assets/${name}`;
const page = (version: string) =>
  `<script type="module" crossorigin src="./assets/${version}.js"></script>` +
  `<link rel="stylesheet" crossorigin href="./assets/${version}.css">`;

type RequestLike = { url: string; method?: string; mode?: string };
type Key = string | URL | RequestLike;
const toUrl = (key: Key) =>
  new URL(typeof key === 'string' || key instanceof URL ? key : key.url, SCOPE).href;

/** Przeglądarka w pamięci: serwer, cache i zdarzenia service workera. */
function createWorld() {
  const server = new Map<string, { status: number; body: string }>();
  const stores = new Map<string, Map<string, string>>();
  const world = {
    online: true,
    cacheBroken: false,
    /** HTML, którego zapis do cache trwa dłużej. */
    slowPage: null as string | null,
    asked: [] as string[],
    server,
    stores,
    files: () => [...(stores.get('consol-v1')?.keys() ?? [])].sort(),
    body: (url: string) => stores.get('consol-v1')?.get(url),
    deploy(version: string) {
      server.clear();
      for (const url of [SCOPE, INDEX]) server.set(url, { status: 200, body: page(version) });
      for (const type of ['js', 'css']) {
        server.set(asset(`${version}.${type}`), { status: 200, body: `${version} ${type}` });
      }
    },
  };

  const openStore = (name: string) => {
    const store = stores.get(name) ?? new Map<string, string>();
    stores.set(name, store);
    const cache = {
      match: async (key: Key) => {
        const body = store.get(toUrl(key));
        return body === undefined ? undefined : new Response(body);
      },
      put: async (key: Key, response: Response) => {
        const body = await response.text();
        if (body === world.slowPage) await new Promise((done) => setTimeout(done, 20));
        store.set(toUrl(key), body);
      },
      delete: async (key: Key) => store.delete(toUrl(key)),
      keys: async () => [...store.keys()].map((url) => ({ url })),
    };
    return cache;
  };
  const caches = {
    open: async (name: string) => {
      if (world.cacheBroken) throw new Error('cache blocked');
      return openStore(name);
    },
    keys: async () => [...stores.keys()],
    delete: async (name: string) => stores.delete(name),
  };
  const fetch = async (key: Key) => {
    const url = toUrl(key);
    world.asked.push(url);
    if (!world.online) throw new TypeError('offline');
    const reply = server.get(url) ?? { status: 404, body: 'Not found' };
    return new Response(reply.body, { status: reply.status });
  };

  const listeners = new Map<string, (event: unknown) => void>();
  const self = {
    registration: { scope: SCOPE },
    location: new URL(`${SCOPE}sw.js`),
    clients: { claim: async () => {} },
    skipWaiting: async () => {},
    addEventListener: (type: string, listener: (event: unknown) => void) =>
      listeners.set(type, listener),
  };
  new Function('self', 'caches', 'fetch', swSource)(self, caches, fetch);

  /** Zwraca odpowiedź (null = brak respondWith) po zakończeniu pracy w tle. */
  async function dispatch(type: string, request?: RequestLike): Promise<Response | null> {
    const background: Promise<unknown>[] = [];
    let response: Promise<Response> | null = null;
    listeners.get(type)!({
      request: request && { method: 'GET', mode: 'cors', ...request },
      waitUntil: (work: Promise<unknown>) => background.push(work),
      respondWith: (reply: Promise<Response>) => (response = Promise.resolve(reply)),
    });
    const result = await (response as Promise<Response> | null);
    await Promise.all(background);
    return result;
  }
  const visit = (url = SCOPE) => dispatch('fetch', { url, mode: 'navigate' });
  const load = (url: string) => dispatch('fetch', { url });
  return Object.assign(world, { dispatch, visit, load });
}

const shell = (version: string) => [asset(`${version}.css`), asset(`${version}.js`), INDEX];

describe('service worker', () => {
  let world: ReturnType<typeof createWorld>;
  beforeEach(async () => {
    world = createWorld();
    world.deploy('v1');
    await world.dispatch('install');
    await world.dispatch('activate');
    world.asked = [];
  });

  it('installs the page with its files and opens offline', async () => {
    expect(world.files()).toEqual(shell('v1'));
    world.online = false;
    for (const url of [SCOPE, INDEX, `${SCOPE}?source=pwa`]) {
      expect(await (await world.visit(url))!.text()).toBe(page('v1'));
    }
    expect(await (await world.load(asset('v1.js')))!.text()).toBe('v1 js');
  });

  it('does not install from an error page', async () => {
    const fresh = createWorld();
    await expect(fresh.dispatch('install')).rejects.toThrow();
    expect(fresh.files()).toEqual([]);
  });

  it('serves cached assets without the network', async () => {
    await world.load(asset('v1.js'));
    expect(world.asked).toEqual([]);
  });

  it('replaces the whole version after an online visit', async () => {
    world.deploy('v2');
    expect(await (await world.visit())!.text()).toBe(page('v2'));
    expect(world.files()).toEqual(shell('v2'));
    expect(world.body(INDEX)).toBe(page('v2'));
  });

  it('keeps the previous version when a new file fails', async () => {
    world.deploy('v2');
    world.server.set(asset('v2.css'), { status: 500, body: 'error' });
    expect(await (await world.visit())!.text()).toBe(page('v2'));
    expect(world.body(INDEX)).toBe(page('v1'));
    expect(world.files()).toEqual(expect.arrayContaining(shell('v1')));
    expect(world.files()).not.toContain(asset('v2.css'));
  });

  it('keeps a complete version when two visits overlap', async () => {
    world.slowPage = page('v1');
    const older = world.visit();
    world.deploy('v2');
    await Promise.all([older, world.visit()]);
    expect(world.body(INDEX)).toBe(page('v2'));
    expect(world.files()).toEqual(shell('v2'));
  });

  it('rebuilds a cache deleted by another app', async () => {
    world.stores.delete('consol-v1');
    await world.visit();
    expect(world.files()).toEqual(shell('v1'));
  });

  it('removes only old caches of Consol', async () => {
    for (const name of ['consol-v0', 'ideas-v1']) world.stores.set(name, new Map());
    await world.dispatch('activate');
    expect([...world.stores.keys()].sort()).toEqual(['consol-v1', 'ideas-v1']);
  });

  it.each<RequestLike>([
    { url: 'https://api.github.com/repos/KokkerStar/Consol/commits' },
    { url: 'https://api.github.com/Consol/assets/v1.js' },
    { url: SCOPE, method: 'POST', mode: 'navigate' },
    { url: `${SCOPE}sw.js`, mode: 'navigate' },
    { url: `${SCOPE}icons/icon-192.png` },
    { url: 'https://kokkerstar.github.io/Ideas/assets/v1.js' },
  ])('leaves other requests to the browser (%j)', async (request) => {
    expect(await world.dispatch('fetch', request)).toBeNull();
    expect(world.asked).toEqual([]);
  });

  it('passes HTTP errors through without caching them', async () => {
    world.server.set(SCOPE, { status: 500, body: 'error' });
    expect((await world.visit())!.status).toBe(500);
    expect((await world.load(asset('missing.js')))!.status).toBe(404);
    expect(world.files()).toEqual(shell('v1'));
    expect(world.body(INDEX)).toBe(page('v1'));
  });

  it('works online when the cache is blocked', async () => {
    world.cacheBroken = true;
    expect(await (await world.visit())!.text()).toBe(page('v1'));
    expect(await (await world.load(asset('v1.js')))!.text()).toBe('v1 js');
  });
});
