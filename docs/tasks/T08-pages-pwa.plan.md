# T08 — GitHub Pages i PWA: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 2–4, `vercel-react-best-practices` w zadaniu 2, `web-design-guidelines` w zadaniu 7. Testy poniżej Architekt uruchomił na wzorcowej implementacji (277 zielonych, typecheck, lint, Prettier i build OK; tryb offline, podmiana wersji i fokus sprawdzone w Chromium); kopiuj je bez zmian. Wzorcowej implementacji nie ma w repo: kod produkcyjny piszesz Ty.

**Cel:** Consol publikuje się na GitHub Pages po każdym merge, daje się zainstalować i otwiera się bez sieci; trzy luki z T06 są zamknięte.

**Architektura:** `public/sw.js` i manifest to statyczne pliki kopiowane do `dist/`; `main.tsx` rejestruje service workera tylko w buildzie; `deploy.yml` publikuje `dist/`. Luki z T06 zamykają `ui/App` (komunikat) i `ui/GithubBar` (zegar, fokus). `domain/`, `app/`, `storage/`, `github/` bez zmian.

**Stack:** bez zmian, bez nowych zależności.

**Spec:** [`docs/tasks/T08-pages-pwa.md`](T08-pages-pwa.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji.
- Istniejące testy zmieniają się tylko tam, gdzie wskazuje zadanie 2.

## Review Focus

1. **HTML w cache bez swoich plików, czyli pusta strona offline** → zadanie 4, „keeps the previous version when a new file fails”.
2. **Consol usuwa cache innej aplikacji albo nie przeżywa usunięcia własnego** → zadanie 4, „removes only old caches of Consol” i „rebuilds a cache deleted by another app”.
3. **Zablokowany cache psuje stronę mimo działającej sieci** → zadanie 4, „works online when the cache is blocked”.
4. **Zegar limitu wpada w pętlę po jego końcu** → zadanie 2, „shows the limit only until it ends” (`getTimerCount`).

---

### Zadanie 1: Gałąź

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t08-pages-pwa`; `npm ci`; `npm test`. Oczekiwane: 253 zielone.

### Zadanie 2: Luki z T06 — `App`, `GithubBar` (TDD)

**Pliki:** zmień `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/GithubBar.tsx`; utwórz `src/ui/GithubBar.test.tsx`.

- [ ] **Krok 1: testy czerwone, `App.test.tsx`.** W tabeli testu „refreshes on demand and reports the result” zamień wiersz `notFound` na:

```tsx
    [
      { ok: false, reason: 'notFound' },
      'Nie udało się odświeżyć danych z GitHuba. Pokazuję ostatnio pobrane dane.',
    ],
```

Na końcu pliku dopisz:

```tsx
describe('App — GitHub messages and focus after T06', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const refresh = 'Odśwież dane z GitHuba';
  const consol = seedProjects.find((p) => p.id === 'consol')!;
  const menu = seedProjects.find((p) => p.id === 'menu')!;

  it('counts failed repos only when some data was refreshed', async () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, projects: [consol, menu] }),
    });
    const github = createGithubService({
      client: {
        fetchSnapshot: async (ref) =>
          ref.name === 'Menu'
            ? { ok: false, reason: 'notFound' }
            : { ok: true, snapshot: { fetchedAt: 1000, commits: [], pulls: [], morePulls: false } },
      },
      cache: createGithubCache(createMemoryStorage()),
      now: () => 1000,
    });
    render(<App service={makeService(storage)} github={github} />);
    await userEvent.click(await screen.findByRole('button', { name: refresh }));
    expect(await screen.findByText('Odświeżono dane z GitHuba. Repo z błędem: 1.')).toBeDefined();
  });

  const noRepo = { ...consol, links: { ...consol.links, repo: null } };
  it.each([
    ['breaks the data', '{'],
    ['removes the last repo', JSON.stringify({ version: 1, projects: [noRepo] })],
  ])('moves focus to main when another window %s', (_, raw) => {
    const storage = createMemoryStorage();
    const service = makeService(storage);
    const github = createGithubService({
      client: { fetchSnapshot: () => new Promise(() => {}) },
      cache: createGithubCache(createMemoryStorage()),
      now: () => 1000,
    });
    render(
      <StrictMode>
        <App service={service} github={github} />
      </StrictMode>,
    );
    const update = (text: string) => {
      storage.setItem(STORAGE_KEY, text);
      act(() => service.refresh());
    };

    button('Pobieram dane…').focus();
    update(raw);
    expect(document.activeElement).toBe(screen.getByRole('main'));

    update(JSON.stringify({ version: 1, projects: [consol] }));
    button('Eksportuj kopię').focus();
    update(raw);
    expect(document.activeElement).toBe(button('Eksportuj kopię'));
  });
});
```

- [ ] **Krok 2: testy czerwone** — `src/ui/GithubBar.test.tsx`:

```tsx
// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GithubBar } from './GithubBar';

const NOW = new Date(2026, 11, 23, 14, 0).getTime();
const MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('GithubBar — rate limit', () => {
  const bar = (blockedUntil: number | null) => (
    <StrictMode>
      <GithubBar loading={false} blockedUntil={blockedUntil} onRefresh={() => {}} />
    </StrictMode>
  );
  const limit = () => screen.queryByText(/Limit zapytań GitHuba/)?.textContent ?? null;
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('shows the limit only until it ends', () => {
    render(bar(NOW + 5 * MINUTE));
    expect(limit()).toBe('Limit zapytań GitHuba. Kolejna próba możliwa po 14:05.');
    advance(5 * MINUTE - 1);
    expect(limit()).not.toBeNull();
    advance(1);
    expect(limit()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('never shows a limit that is already over', () => {
    render(bar(NOW));
    expect(limit()).toBeNull();
  });

  it('shows a new limit after an old one', () => {
    const { rerender } = render(bar(NOW + MINUTE));
    advance(MINUTE);
    expect(limit()).toBeNull();
    rerender(bar(NOW + 3 * MINUTE));
    expect(limit()).toBe('Limit zapytań GitHuba. Kolejna próba możliwa po 14:03.');
    advance(2 * MINUTE);
    expect(limit()).toBeNull();
  });

  it('follows a limit moved by another window', () => {
    const { rerender } = render(bar(NOW + MINUTE));
    rerender(bar(NOW + 2 * MINUTE));
    advance(MINUTE);
    expect(limit()).toBe('Limit zapytań GitHuba. Kolejna próba możliwa po 14:02.');
    rerender(bar(null));
    expect(limit()).toBeNull();
  });
});
```

- [ ] **Krok 3: zielone.** Wskazówki:
  - Lint odrzuca `Date.now()` w renderze. Trzymaj bieżący czas w stanie (inicjalizator funkcją) i ustawiaj go jednym `setTimeout` na `blockedUntil`; po końcu limitu żaden zegar już nie działa.
  - `setTimeout` powyżej `2 ** 31 - 1` ms odpala od razu, więc ogranicz opóźnienie do tej wartości.
  - Fokus: sprzątanie `useLayoutEffect` w `GithubBar` działa, gdy przycisk jest jeszcze w DOM. Jeśli ma fokus, przenieś go na `closest('main')` z `preventScroll`. Zwykły `useEffect` jest za późno: fokus jest już na `<body>`.

  Oczekiwane: `npm test` → 260 zielonych.

### Zadanie 3: Manifest i `index.html` (TDD)

**Pliki:** utwórz `public/manifest.webmanifest`, `src/pwa.test.ts`; zmień `index.html`.

- [ ] **Krok 1: testy czerwone** — `src/pwa.test.ts` (importuje manifest, więc bez niego cały plik jest czerwony):

```ts
import { describe, expect, it } from 'vitest';
import indexHtml from '../index.html?raw';
import manifestText from '../public/manifest.webmanifest?raw';

const publicFiles = Object.keys(import.meta.glob('../public/**/*.{png,svg}', { query: '?url' }));
const exists = (path: string) => publicFiles.includes(`../public/${path}`);

describe('PWA files', () => {
  it('describes an installable app with relative addresses', () => {
    const manifest = JSON.parse(manifestText);
    expect(manifest).toMatchObject({
      name: 'Consol — panel kontroli projektów',
      short_name: 'Consol',
      description: 'Status, etap i następny krok każdego projektu na jednym ekranie.',
      lang: 'pl',
      start_url: './',
      scope: './',
      display: 'standalone',
      background_color: '#f4f6f9',
      theme_color: '#f4f6f9',
    });
    expect(manifest.icons).toEqual([
      { src: 'icons/icon-192.png', sizes: '192x192', type: 'image/png' },
      { src: 'icons/icon-512.png', sizes: '512x512', type: 'image/png' },
      {
        src: 'icons/icon-maskable-512.png',
        sizes: '512x512',
        type: 'image/png',
        purpose: 'maskable',
      },
    ]);
    for (const icon of manifest.icons as { src: string }[]) {
      expect(exists(icon.src), icon.src).toBe(true);
    }
  });

  it('links the manifest and icons from index.html without root addresses', () => {
    const tags = (indexHtml.match(/<(?:link|meta|script)\b[^>]*>/g) ?? []).map((tag) =>
      Object.fromEntries(
        [...tag.matchAll(/([\w-]+)="([^"]*)"/g)].map(([, key, value]) => [key, value]),
      ),
    );
    const has = (attributes: Record<string, string>) =>
      expect(tags).toContainEqual(expect.objectContaining(attributes));
    has({ rel: 'manifest', href: 'manifest.webmanifest' });
    has({ rel: 'icon', href: 'favicon.svg', type: 'image/svg+xml' });
    has({ rel: 'apple-touch-icon', href: 'icons/apple-touch-icon.png' });
    has({ name: 'theme-color', content: '#f4f6f9' });
    has({
      name: 'description',
      content: 'Status, etap i następny krok każdego projektu na jednym ekranie.',
    });
    has({ type: 'module', src: './src/main.tsx' });
    expect(exists('favicon.svg')).toBe(true);
    expect(exists('icons/apple-touch-icon.png')).toBe(true);
    expect(indexHtml).not.toMatch(/(?:href|src)="\//);
  });
});
```

- [ ] **Krok 2: zielone.** Manifest skopiuj ze specyfikacji. Oczekiwane: `npm test` → 262 zielone.

### Zadanie 4: Service worker (TDD)

**Pliki:** utwórz `public/sw.js`, `src/sw.test.ts`.

- [ ] **Krok 1: testy czerwone** — `src/sw.test.ts`:

```ts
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
        store.set(toUrl(key), await response.text());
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
```

- [ ] **Krok 2: zielone.** Wskazówki:
  - Adresy do `fetch` i cache podawaj jako pełny tekst URL liczony z `self.registration.scope`. Podstawione środowisko ma `match`, `put`, `delete` i `keys`, bez `addAll`.
  - Przy nawigacji sklonuj odpowiedź, zanim trafi do okna, a `waitUntil` wywołaj synchronicznie w obsłudze zdarzenia.
  - Porównuj adres bez parametrów (`origin + pathname`), żeby `./?source=pwa` też otwierało się offline.
  - Błąd zapisu w tle łap w `waitUntil`; w `install` ma wyjść na zewnątrz, żeby przeglądarka ponowiła instalację.

  Oczekiwane: `npm test` → 277 zielonych.

### Zadanie 5: Rejestracja — `main.tsx`

- [ ] **Krok 1:** dopisz blok z kontraktu `src/main.tsx`. Odrzucone Promise z `register` i `persist` łap pustym `catch`. Gotowe, gdy po `npm run build` i `npm run preview` w narzędziach przeglądarki widać aktywny `sw.js`, a po `npm run dev` nie ma rejestracji (`dev` i `preview` mają różne porty, więc osobne service workery).

### Zadanie 6: Publikacja — `deploy.yml`, `README.md`

- [ ] **Krok 1:** `.github/workflows/deploy.yml` wg kontraktu; checkout i setup-node skopiuj z `ci.yml` razem z SHA. Workflow uruchomi się dopiero po merge, więc porównaj plik z kontraktem punkt po punkcie.
- [ ] **Krok 2:** w `README.md` dopisz adres `https://kokkerstar.github.io/Consol/` i jedno zdanie: dane są osobne w każdej przeglądarce, przenosi się je przez „Eksportuj kopię” i „Importuj kopię”.

### Zadanie 7: Checki, ręczne sprawdzenie, PR

- [ ] **Krok 1:** `npm run check`. Oczekiwane: typecheck 0, lint 0/0, Prettier OK, 277 testów zielonych, build OK; w `dist/` są `sw.js`, `manifest.webmanifest`, `favicon.svg` i `icons/`.
- [ ] **Krok 2:** sprawdź punkt „`npm run build`, potem `npm run preview`” z kryteriów akceptacji i opisz wynik w raporcie. Nową wersję zasymulujesz, zmieniając na chwilę podtytuł w `App.tsx` i budując ponownie; potem cofnij zmianę.
- [ ] **Krok 3:** commit, `git push -u origin t08-pages-pwa`, PR do `main` z szablonu (raport + pakiet). W „Następny krok” wpisz dla Dawida: przed merge ustawić Settings → Pages → Source: GitHub Actions. Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
