# T06 — Dane z GitHuba na kartach: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 2–8, `frontend-design` i `vercel-react-best-practices` w zadaniach 2, 7 i 8, `web-design-guidelines` w zadaniu 9.

**Cel:** karta projektu z publicznym repo pokazuje otwarte PR-y, ostatnie commity i wynik CI; awaria GitHuba nie wpływa na resztę aplikacji; dwie luki z T05 są zamknięte.

**Architektura:** `domain/github.ts` (typy, reguły, walidacja) → `storage/githubCache.ts` i `github/githubClient.ts` → `app/githubService.ts` (kolejka, limit, stan) → `ui/GithubSection`, `ui/GithubBar`, `ui/App`. `projectService` bez zmian.

**Stack:** bez zmian, bez nowych zależności.

**Spec:** [`docs/tasks/T06-github-data.md`](T06-github-data.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji.
- Testy nie łączą się z siecią. `consol.projects.v1` zapisuje wyłącznie `projectService`.
- Istniejące testy zmieniają się tylko tam, gdzie wskazują zadania 2 i 8.

## Review Focus

1. **Efekt w `App` pyta GitHuba w pętli i zużywa limit** → zadanie 8, „fetches missing data once on open, silently, only for GitHub repos” (`StrictMode`).
2. **Odświeżanie strony mimo limitu przedłuża blokadę** → zadanie 6, „waits for the rate limit, also in a new window”.
3. **Awaria kasuje ostatnie dobre dane** → zadanie 6, „keeps old data after … and goes on”.
4. **Dwa okna nadpisują sobie cache** → zadanie 6, „shares results between windows”.
5. **Zablokowany `localStorage` psuje sekcję GitHub** → zadanie 6, „works when the cache cannot be saved”.

---

### Zadanie 1: Gałąź

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t06-github-data`; `npm ci`; `npm test`. Oczekiwane: 160 zielonych.

### Zadanie 2: Luki z T05 — `BackupPanel`, `App` (TDD)

**Pliki:** zmień `src/ui/BackupPanel.tsx`, `src/ui/BackupPanel.test.tsx`, `src/ui/App.tsx`, `src/ui/App.test.tsx`.

- [ ] **Krok 1: testy czerwone, `BackupPanel.test.tsx`.** W `setup` utwórz `const onAttempt = vi.fn();`, przekaż go do `BackupPanel` i zwróć razem z resztą. W teście „offers only the import when stored data is unreadable” zamień dwie pierwsze linie na:

```tsx
    const { user, onExport } = setup({ boardCount: null });
    expect(button('Eksportuj kopię').getAttribute('aria-disabled')).toBe('true');
    await user.click(button('Eksportuj kopię'));
    expect(onExport).not.toHaveBeenCalled();
```

Na końcu `describe('BackupPanel')` dopisz:

```tsx
  it('reports every import attempt that replaces an earlier message', async () => {
    const { user, onAttempt } = setup({ editing: true });
    await user.upload(input(), file(validText));
    await screen.findByRole('group');
    expect(onAttempt).toHaveBeenCalledTimes(1);
    await user.click(button('Zastąp projekty'));
    expect(onAttempt).toHaveBeenCalledTimes(2);
  });
```

- [ ] **Krok 2: testy czerwone, `App.test.tsx`.** Na końcu pliku dopisz:

```tsx
describe('App — messages and focus after T05', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const status = () => screen.getByRole('status').textContent;

  it('clears the old message when a bad file is chosen', async () => {
    const user = userEvent.setup();
    render(<App service={makeService(createMemoryStorage())} />);
    const input = screen.getByLabelText('Plik kopii');
    await user.upload(input, new File([serializeBackup(seedProjects, 1000)], 'kopia.json'));
    await user.click(await screen.findByRole('button', { name: 'Zastąp projekty' }));
    expect(status()).toBe('Zaimportowano kopię. Liczba projektów: 5.');
    await user.upload(input, new File(['{'], 'zly.json'));
    expect((await screen.findByRole('alert')).textContent).toBe('To nie jest plik kopii Consola.');
    expect(status()).toBe('');
  });

  it('keeps focus on the export button when another window breaks the data', () => {
    const storage = createMemoryStorage();
    const service = makeService(storage);
    render(<App service={service} />);
    const exportButton = button('Eksportuj kopię');
    exportButton.focus();
    storage.setItem(STORAGE_KEY, '{');
    act(() => service.refresh());
    expect(button('Eksportuj kopię')).toBe(exportButton);
    expect(document.activeElement).toBe(exportButton);
    expect(exportButton.getAttribute('aria-disabled')).toBe('true');
  });
});
```

- [ ] **Krok 3: zielone.** „Eksportuj kopię” renderuj bezwarunkowo; od `boardCount` zależą tylko `aria-disabled` i obsługa kliknięcia. Oczekiwane: `npm test` → 163 zielone.

### Zadanie 3: Domena — `github.ts` (TDD)

**Pliki:** utwórz `src/domain/github.ts`, `src/domain/github.test.ts`.

**Interfejsy:** produkuje typy i funkcje z sekcji „`src/domain/github.ts`” specyfikacji.

- [ ] **Krok 1: testy czerwone** — `src/domain/github.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  ciStateFor,
  commitTitle,
  isStale,
  parseRepoRef,
  parseSnapshot,
  projectRepos,
  repoKey,
  type GithubSnapshot,
  type WorkflowRun,
} from './github';
import type { Project } from './project';
import { seedProjects } from './seedProjects';

const MIN = 60_000;
const SHA = 'a'.repeat(40);
const snapshot: GithubSnapshot = {
  fetchedAt: 1000,
  commits: [{ sha: SHA, title: 'feat: a', date: 500, ci: 'passed' }],
  pulls: [{ number: 12, title: 'docs: b', draft: true, ci: null }],
  morePulls: false,
};

describe('parseRepoRef', () => {
  it.each([
    'https://github.com/KokkerStar/Consol',
    'https://github.com/KokkerStar/Consol/',
    'https://github.com/KokkerStar/Consol.git',
    'https://github.com/KokkerStar/Consol/pull/11',
    'https://www.github.com/KokkerStar/Consol?tab=readme#top',
  ])('reads %s', (url) => {
    expect(parseRepoRef(url)).toEqual({ owner: 'KokkerStar', name: 'Consol' });
  });

  it.each([
    null,
    'nie adres',
    'http://github.com/a/b',
    'https://gitlab.com/a/b',
    'https://github.com.evil.pl/a/b',
    'https://github.com/a',
    'https://github.com/a/%2e%2e',
    'https://github.com/a/b%20c',
    'https://github.com/a/.git',
  ])('rejects %s', (url) => {
    expect(parseRepoRef(url)).toBeNull();
  });
});

describe('projectRepos', () => {
  it('lists every repo once, in board order', () => {
    const consol = seedProjects.find((p) => p.id === 'consol')!;
    const copy: Project = {
      ...consol,
      id: 'copy',
      name: 'Zzz',
      links: { ...consol.links, repo: 'https://github.com/kokkerstar/CONSOL' },
    };
    const noRepo: Project = { ...consol, id: 'no', links: { ...consol.links, repo: null } };
    expect(projectRepos([...seedProjects, copy, noRepo]).map(repoKey)).toEqual([
      'kokkerstar/consol',
      'kokkerstar/capital',
      'kokkerstar/menu',
      'kokkerstar/ideas',
      'kokkerstar/learnter',
    ]);
  });
});

describe('commitTitle', () => {
  it.each([
    ['Merge pull request #11 from a/b\n\nfeat: JSON backup', 'feat: JSON backup (#11)'],
    ['Merge pull request #11 from a/b', 'Merge pull request #11 from a/b'],
    ['  fix: focus \r\n\r\nbody', 'fix: focus'],
    ['', '(bez opisu)'],
    ['x'.repeat(300), 'x'.repeat(200)],
  ])('shortens %j', (message, title) => {
    expect(commitTitle(message)).toBe(title);
  });
});

describe('ciStateFor', () => {
  const run = (overrides: Partial<WorkflowRun> = {}): WorkflowRun => ({
    workflowId: 1,
    event: 'push',
    runNumber: 1,
    headSha: SHA,
    status: 'completed',
    conclusion: 'success',
    ...overrides,
  });

  it.each(['failure', 'timed_out', 'startup_failure', 'cancelled', 'action_required'])(
    'treats %s as failed, also next to a running workflow',
    (conclusion) => {
      const running = run({ workflowId: 2, status: 'in_progress', conclusion: null });
      expect(ciStateFor(SHA, [running, run({ conclusion })])).toBe('failed');
    },
  );

  it.each<[string, WorkflowRun[], string | null]>([
    ['no runs', [], null],
    ['another commit', [run({ headSha: 'b'.repeat(40) })], null],
    ['only skipped', [run({ conclusion: 'skipped' })], null],
    ['skipped and success', [run({ conclusion: 'skipped' }), run({ workflowId: 2 })], 'passed'],
    ['queued', [run(), run({ workflowId: 2, status: 'queued', conclusion: null })], 'running'],
    ['newer success', [run({ runNumber: 2 }), run({ conclusion: 'failure' })], 'passed'],
    [
      'another event',
      [run({ runNumber: 2 }), run({ event: 'x', conclusion: 'failure' })],
      'failed',
    ],
  ])('handles %s', (_, runs, expected) => {
    expect(ciStateFor(SHA, runs)).toBe(expected);
  });
});

describe('isStale', () => {
  it.each([
    [1000 + 30 * MIN - 1, false],
    [1000 + 30 * MIN, true],
    [999, true],
  ])('at %i is %s', (now, expected) => {
    expect(isStale(snapshot, now)).toBe(expected);
  });

  it('treats missing data as stale', () => {
    expect(isStale(null, 0)).toBe(true);
  });
});

describe('parseSnapshot', () => {
  it('accepts valid data and drops unknown keys', () => {
    expect(parseSnapshot({ ...snapshot, extra: 1 })).toEqual(snapshot);
  });

  const commit = snapshot.commits[0]!;
  const pull = snapshot.pulls[0]!;
  it.each<[string, unknown]>([
    ['null', null],
    ['a text fetchedAt', { ...snapshot, fetchedAt: '1' }],
    ['a bad sha', { ...snapshot, commits: [{ ...commit, sha: '../x' }] }],
    ['a bad date', { ...snapshot, commits: [{ ...commit, date: null }] }],
    ['a bad number', { ...snapshot, pulls: [{ ...pull, number: 1.5 }] }],
    ['a bad ci', { ...snapshot, pulls: [{ ...pull, ci: 'x' }] }],
    ['too many commits', { ...snapshot, commits: [commit, commit, commit, commit] }],
    ['missing morePulls', { ...snapshot, morePulls: undefined }],
  ])('rejects %s', (_, value) => {
    expect(parseSnapshot(value)).toBeNull();
  });
});
```

- [ ] **Krok 2: zielone.** Składaj wynik `parseSnapshot` z nazwanych pól, żeby nieznane klucze odpadły. Oczekiwane: `npm test` → 208 zielonych.

### Zadanie 4: Storage — `githubCache.ts` (TDD)

**Pliki:** utwórz `src/storage/githubCache.ts`, `src/storage/githubCache.test.ts`.

**Interfejsy:** używa `parseSnapshot`, `StorageLike`; produkuje `GITHUB_CACHE_KEY`, `GithubCacheData`, `GithubCache`, `createGithubCache`.

- [ ] **Krok 1: testy czerwone** — `src/storage/githubCache.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { GithubSnapshot } from '../domain/github';
import { createGithubCache, GITHUB_CACHE_KEY } from './githubCache';
import { createMemoryStorage } from './projectRepository';

const snapshot: GithubSnapshot = { fetchedAt: 1, commits: [], pulls: [], morePulls: false };
const empty = { blockedUntil: null, snapshots: new Map() };
const load = (raw: string) =>
  createGithubCache(createMemoryStorage({ [GITHUB_CACHE_KEY]: raw })).load();

describe('createGithubCache', () => {
  it('round-trips the data', () => {
    const cache = createGithubCache(createMemoryStorage());
    const data = { blockedUntil: 5, snapshots: new Map([['a/b', snapshot]]) };
    expect(cache.load()).toEqual(empty);
    expect(cache.save(data)).toBe(true);
    expect(cache.load()).toEqual(data);
  });

  it.each(['{', 'null', '[]', '{"version":2,"snapshots":{}}', '{"version":1}'])(
    'treats %s as empty',
    (raw) => {
      expect(load(raw)).toEqual(empty);
    },
  );

  it('skips only the broken entry', () => {
    const raw = JSON.stringify({
      version: 1,
      blockedUntil: 'x',
      snapshots: { 'a/b': snapshot, 'c/d': { fetchedAt: 1 } },
    });
    expect(load(raw)).toEqual({ blockedUntil: null, snapshots: new Map([['a/b', snapshot]]) });
  });

  it('survives a storage that throws', () => {
    const fail = () => {
      throw new Error('blocked');
    };
    const cache = createGithubCache({ getItem: fail, setItem: fail });
    expect(cache.load()).toEqual(empty);
    expect(cache.save(empty)).toBe(false);
  });
});
```

- [ ] **Krok 2: zielone.** Oczekiwane: `npm test` → 216 zielonych.

### Zadanie 5: GitHub — `githubClient.ts` (TDD)

**Pliki:** utwórz `src/github/githubClient.ts`, `src/github/githubClient.test.ts`.

**Interfejsy:** używa `commitTitle`, `ciStateFor`, `parseSnapshot`; produkuje `GithubFetchResult`, `GithubClient`, `createGithubClient`.

- [ ] **Krok 1: testy czerwone** — `src/github/githubClient.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import { createGithubClient } from './githubClient';

const NOW = 1_000_000;
const BASE = 'https://api.github.com/repos/KokkerStar/Consol';
const ref = { owner: 'KokkerStar', name: 'Consol' };
const sha = (letter: string) => letter.repeat(40);

const commits = [
  {
    sha: sha('a'),
    commit: {
      message: 'Merge pull request #11 from x/y\n\nfeat: backup',
      committer: { date: '2026-12-23T22:40:29Z' },
    },
  },
];
const pull = (number: number) => ({
  number,
  title: `PR ${number}`,
  draft: number === 12,
  head: { sha: sha('b') },
});
const run = {
  workflow_id: 1,
  event: 'pull_request',
  run_number: 1,
  head_sha: sha('b'),
  status: 'completed',
  conclusion: 'success',
};
const json = (body: unknown) => () => Response.json(body);
const status =
  (code: number, headers: Record<string, string> = {}) =>
  () =>
    new Response('{}', { status: code, headers });

type Reply = () => Response | Promise<Response>;

/** Odpowiada kolejno: commity, PR-y, przebiegi CI. */
function setup(...overrides: (Reply | undefined)[]) {
  const defaults: Reply[] = [json(commits), json([pull(12)]), json({ workflow_runs: [run] })];
  const replies = defaults.map((reply, i) => overrides[i] ?? reply);
  let active = 0;
  let next = 0;
  const fetchMock = vi.fn<typeof fetch>(async () => {
    active += 1;
    expect(active).toBe(1);
    await Promise.resolve();
    active -= 1;
    return replies[next++]!();
  });
  const client = createGithubClient({ fetch: fetchMock, now: () => NOW });
  return { fetchMock, load: () => client.fetchSnapshot(ref) };
}

describe('createGithubClient', () => {
  it('builds a snapshot from three plain requests sent one by one', async () => {
    const { fetchMock, load } = setup();
    expect(await load()).toEqual({
      ok: true,
      snapshot: {
        fetchedAt: NOW,
        commits: [
          {
            sha: sha('a'),
            title: 'feat: backup (#11)',
            date: Date.UTC(2026, 11, 23, 22, 40, 29),
            ci: null,
          },
        ],
        pulls: [{ number: 12, title: 'PR 12', draft: true, ci: 'passed' }],
        morePulls: false,
      },
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${BASE}/commits?per_page=3`,
      `${BASE}/pulls?state=open&per_page=4`,
      `${BASE}/actions/runs?per_page=30&exclude_pull_requests=true`,
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.credentials).toBe('omit');
      expect(init?.headers).toBeUndefined();
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('keeps three pull requests and marks that there are more', async () => {
    const { load } = setup(undefined, json([15, 14, 13, 12].map(pull)));
    expect(await load()).toMatchObject({
      snapshot: { pulls: [{ number: 15 }, { number: 14 }, { number: 13 }], morePulls: true },
    });
  });

  it('accepts an empty repo', async () => {
    const { load } = setup(status(409));
    expect(await load()).toMatchObject({ ok: true, snapshot: { commits: [] } });
  });

  it.each<[string, Reply, object]>([
    ['404', status(404), { reason: 'notFound' }],
    ['a plain 403', status(403), { reason: 'failed' }],
    ['500', status(500), { reason: 'failed' }],
    ['broken JSON', () => new Response('<html>'), { reason: 'failed' }],
    ['an unexpected shape', json([{ sha: 'x' }]), { reason: 'failed' }],
    ['no network', () => Promise.reject(new TypeError('fetch')), { reason: 'network' }],
    [
      'a timeout',
      () => Promise.reject(new DOMException('timeout', 'TimeoutError')),
      { reason: 'network' },
    ],
    [
      'a spent limit',
      status(403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '5000' }),
      { reason: 'rateLimited', until: 5_000_000 },
    ],
    [
      'retry-after',
      status(403, { 'retry-after': '30', 'x-ratelimit-reset': '5000' }),
      { reason: 'rateLimited', until: NOW + 30_000 },
    ],
    ['429 without headers', status(429), { reason: 'rateLimited', until: NOW + 60_000 }],
  ])('reports %s', async (_, reply, expected) => {
    expect(await setup(reply).load()).toEqual({ ok: false, ...expected });
  });

  it('stops at the first failed request', async () => {
    const { fetchMock, load } = setup(undefined, status(500));
    expect(await load()).toEqual({ ok: false, reason: 'failed' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
```

- [ ] **Krok 2: zielone.** Wskazówki:
  - Odpowiedź API jest niezaufana: złożony wynik przepuść przez `parseSnapshot`, `null` albo wyjątek przy składaniu → `failed`.
  - `response.json()` rzuca `SyntaxError` przy złym JSON-ie (`failed`), a błąd przerwania przy limicie czasu (`network`).
  - Tytuł PR-a też przechodzi przez `commitTitle` (przycięcie, limit 200, pusty tekst).

  Oczekiwane: `npm test` → 230 zielonych.

### Zadanie 6: App — `githubService.ts` (TDD)

**Pliki:** utwórz `src/app/githubService.ts`, `src/app/githubService.test.ts`.

**Interfejsy:** używa `GithubClient`, `GithubCache`, `isStale`, `repoKey`; produkuje `GithubEntry`, `GithubState`, `RefreshSummary`, `GithubService`, `createGithubService`.

- [ ] **Krok 1: testy czerwone** — `src/app/githubService.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import type { GithubSnapshot, RepoRef } from '../domain/github';
import type { GithubFetchResult } from '../github/githubClient';
import { createGithubCache } from '../storage/githubCache';
import { createMemoryStorage, type StorageLike } from '../storage/projectRepository';
import { createGithubService } from './githubService';

const HALF_HOUR = 30 * 60_000;
const [a, b, c] = ['a', 'b', 'c'].map((name): RepoRef => ({ owner: 'x', name })) as [
  RepoRef,
  RepoRef,
  RepoRef,
];
const snap = (fetchedAt: number): GithubSnapshot => ({
  fetchedAt,
  commits: [],
  pulls: [],
  morePulls: false,
});

function setup(storage: StorageLike = createMemoryStorage()) {
  const clock = { now: 1_000_000 };
  const replies = new Map<string, GithubFetchResult>();
  const fetchSnapshot = vi.fn(async (ref: RepoRef): Promise<GithubFetchResult> => {
    await Promise.resolve();
    return replies.get(ref.name) ?? { ok: true, snapshot: snap(clock.now) };
  });
  const service = createGithubService({
    client: { fetchSnapshot },
    cache: createGithubCache(storage),
    now: () => clock.now,
  });
  const asked = () => fetchSnapshot.mock.calls.map(([ref]) => ref.name);
  const entry = (name: string) => service.getState().entries.get(`x/${name}`);
  return { service, storage, clock, replies, fetchSnapshot, asked, entry };
}

describe('createGithubService', () => {
  it('starts from the cache without asking GitHub', async () => {
    const { service, storage } = setup();
    await service.refreshAll([a]);
    const next = setup(storage);
    expect(next.entry('a')).toEqual({ snapshot: snap(1_000_000), error: null });
    expect(next.asked()).toEqual([]);
  });

  it('asks only for missing or stale repos unless all are requested', async () => {
    const { service, clock, asked } = setup();
    await service.refreshStale([a, b]);
    clock.now += HALF_HOUR - 1;
    const before = service.getState();
    expect(await service.refreshStale([a, b])).toEqual({ updated: 0, failed: 0, stopped: null });
    expect(service.getState()).toBe(before);
    expect(asked()).toEqual(['a', 'b']);
    await service.refreshAll([a, b]);
    clock.now += HALF_HOUR;
    expect(await service.refreshStale([a, b])).toEqual({ updated: 2, failed: 0, stopped: null });
    expect(asked()).toEqual(['a', 'b', 'a', 'b', 'a', 'b']);
  });

  it('runs one queue and picks up repos added while loading', async () => {
    const { service, asked } = setup();
    const loading: boolean[] = [];
    service.subscribe(() => loading.push(service.getState().loading));
    const results = await Promise.all([
      service.refreshStale([a]),
      service.refreshStale([a]),
      service.refreshStale([a, b]),
    ]);
    expect(asked()).toEqual(['a', 'b']);
    expect(results).toEqual(Array(3).fill({ updated: 2, failed: 0, stopped: null }));
    expect(loading[0]).toBe(true);
    expect(loading.at(-1)).toBe(false);
    expect(loading.filter((value) => !value)).toHaveLength(1);
  });

  it.each(['notFound', 'failed'] as const)(
    'keeps old data after %s and goes on',
    async (reason) => {
      const { service, clock, replies, asked, entry } = setup();
      await service.refreshAll([a]);
      replies.set('a', { ok: false, reason });
      clock.now += HALF_HOUR;
      expect(await service.refreshStale([a, b])).toEqual({ updated: 1, failed: 1, stopped: null });
      expect(entry('a')).toEqual({ snapshot: snap(1_000_000), error: reason });
      expect(entry('b')?.error).toBeNull();
      await service.refreshStale([a, b]);
      expect(asked()).toEqual(['a', 'a', 'b']);
      replies.clear();
      await service.refreshAll([a]);
      expect(entry('a')).toEqual({ snapshot: snap(clock.now), error: null });
    },
  );

  it('stops the queue when the network is down', async () => {
    const { service, replies, asked, entry } = setup();
    replies.set('b', { ok: false, reason: 'network' });
    expect(await service.refreshAll([a, b, c])).toEqual({
      updated: 1,
      failed: 1,
      stopped: 'network',
    });
    expect(asked()).toEqual(['a', 'b']);
    expect(entry('b')).toEqual({ snapshot: null, error: 'network' });
    expect(entry('c')).toBeUndefined();
    expect(service.getState().loading).toBe(false);
  });

  it('waits for the rate limit, also in a new window', async () => {
    const { service, storage, clock, replies, asked, entry } = setup();
    const until = clock.now + 5000;
    replies.set('a', { ok: false, reason: 'rateLimited', until });
    const stopped = { updated: 0, failed: 0, stopped: 'rateLimited' };
    expect(await service.refreshAll([a, b])).toEqual(stopped);
    expect(asked()).toEqual(['a']);
    expect(entry('a')).toBeUndefined();

    const next = setup(storage);
    expect(next.service.getState().blockedUntil).toBe(until);
    expect(await next.service.refreshStale([a])).toEqual(stopped);
    expect(await next.service.refreshAll([a])).toEqual(stopped);
    expect(next.asked()).toEqual([]);
    next.clock.now = until;
    await next.service.refreshAll([a]);
    expect(next.service.getState().blockedUntil).toBeNull();
    service.reload();
    expect(service.getState().blockedUntil).toBeNull();
  });

  it('shares results between windows', async () => {
    const first = setup();
    const second = setup(first.storage);
    await first.service.refreshAll([a]);
    await second.service.refreshAll([b]);
    first.service.reload();
    expect([...first.service.getState().entries.keys()]).toEqual(['x/a', 'x/b']);
    expect([...setup(first.storage).service.getState().entries.keys()]).toEqual(['x/a', 'x/b']);
    expect(first.asked()).toEqual(['a']);
  });

  it('works when the cache cannot be saved', async () => {
    const fail = () => {
      throw new Error('blocked');
    };
    const { service, entry } = setup({ getItem: fail, setItem: fail });
    expect(await service.refreshAll([a])).toEqual({ updated: 1, failed: 0, stopped: null });
    service.reload();
    expect(entry('a')?.snapshot).toEqual(snap(1_000_000));
  });
});
```

- [ ] **Krok 2: zielone.** Wskazówki:
  - Kolejka jako `Map` z `repoKey`: pętla `for…of` po `Map` obejmuje wpisy dołożone w trakcie.
  - `blockedUntil` sprawdzaj przed `loading: true`, żeby blokada nie migała w UI.
  - `reload` bierze z cache wpisy nowsze niż w stanie, więc dane z nieudanego zapisu cache nie znikają.

  Oczekiwane: `npm test` → 239 zielonych.

### Zadanie 7: UI — `GithubSection`, `ProjectCard` (TDD)

**Pliki:** utwórz `src/ui/GithubSection.tsx`, `src/ui/GithubSection.test.tsx`; zmień `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`.

**Interfejsy:** używa `GithubEntry`, `RepoRef`, `formatLocalDate`, `formatLocalTime`; produkuje `GithubSection` i prop `children` w `ProjectCard`.

- [ ] **Krok 1: testy czerwone** — `src/ui/GithubSection.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { GithubSnapshot } from '../domain/github';
import { GithubSection } from './GithubSection';

afterEach(cleanup);

const repo = { owner: 'KokkerStar', name: 'Consol' };
const sha = 'a'.repeat(40);
const date = new Date(2026, 11, 23, 22, 5).getTime();
const snapshot: GithubSnapshot = {
  fetchedAt: date,
  commits: [{ sha, title: 'feat: kopia (#11)', date, ci: 'failed' }],
  pulls: [
    { number: 13, title: 'T06', draft: true, ci: 'running' },
    { number: 12, title: 'Spec', draft: false, ci: 'passed' },
  ],
  morePulls: true,
};
const text = () => screen.getByRole('region', { name: 'GitHub' }).textContent;

describe('GithubSection', () => {
  it('links pull requests and commits and names their CI result', () => {
    render(<GithubSection repo={repo} entry={{ snapshot, error: null }} />);
    const links = screen.getAllByRole<HTMLAnchorElement>('link');
    expect(links.map((link) => [link.textContent, link.href])).toEqual([
      ['#13 T06', 'https://github.com/KokkerStar/Consol/pull/13'],
      ['#12 Spec', 'https://github.com/KokkerStar/Consol/pull/12'],
      ['Wszystkie PR-y', 'https://github.com/KokkerStar/Consol/pulls'],
      ['feat: kopia (#11)', `https://github.com/KokkerStar/Consol/commit/${sha}`],
    ]);
    for (const link of links) {
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener noreferrer');
    }
    const items = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(items[0]).toMatch(/szkic.*CI w toku/);
    expect(items[1]).toContain('CI OK');
    expect(items[1]).not.toContain('szkic');
    expect(items[2]).toContain('2026-12-23');
    expect(items[2]).toContain('CI: błąd');
    expect(text()).toContain('Stan z 2026-12-23 22:05');
  });

  it('describes an empty repo', () => {
    const empty = { ...snapshot, commits: [], pulls: [], morePulls: false };
    render(<GithubSection repo={repo} entry={{ snapshot: empty, error: null }} />);
    expect(text()).toContain('Brak otwartych PR-ów');
    expect(text()).toContain('Brak commitów');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says when nothing has been fetched yet', () => {
    render(<GithubSection repo={repo} entry={null} />);
    expect(text()).toContain('Brak pobranych danych.');
  });

  it.each([
    ['notFound', 'Nie znaleziono repo. Jest prywatne albo adres jest błędny.'],
    ['network', 'Brak połączenia z GitHubem.'],
    ['failed', 'GitHub zwrócił błąd. Spróbuj ponownie później.'],
  ] as const)('shows %s with and without older data', (error, message) => {
    const { rerender } = render(<GithubSection repo={repo} entry={{ snapshot, error }} />);
    expect(text()).toContain(message);
    expect(text()).toContain('Stan z 2026-12-23 22:05');
    rerender(<GithubSection repo={repo} entry={{ snapshot: null, error }} />);
    expect(text()).toContain(message);
    expect(text()).not.toContain('Brak pobranych danych.');
  });
});
```

Na końcu głównego `describe` w `ProjectCard.test.tsx` dopisz:

```tsx
  it('shows extra content in the view and hides it while editing', async () => {
    const user = userEvent.setup();
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={() => {}}
      >
        <p>Dodatek</p>
      </ProjectCard>,
    );
    expect(screen.getByText('Dodatek')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    expect(screen.queryByText('Dodatek')).toBeNull();
  });
```

- [ ] **Krok 2: zielone.** Nagłówek „GitHub” to `h3` z `useId`, podtytuły `h4`. Błąd to zwykły `<p>`: `role="alert"` zostaje dla działań użytkownika. Oczekiwane: `npm test` → 246 zielonych.

### Zadanie 8: UI — `GithubBar`, `App`, `main.tsx`, style (TDD)

**Pliki:** utwórz `src/ui/GithubBar.tsx`; zmień `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`, `src/main.tsx`.

**Interfejsy:** używa `createGithubService`, `projectRepos`, `GithubSection`; `App` dostaje prop `github: GithubService`.

- [ ] **Krok 1: testy czerwone, `App.test.tsx`.** Dodaj importy `StrictMode` (react), `createGithubService`, `createGithubCache`, typy `RepoRef` i `GithubFetchResult`. Pod `makeService` dopisz:

```tsx
/** GitHub, który nigdy nie odpowiada: testy bez danych z GitHuba. */
function idleGithub() {
  return createGithubService({
    client: { fetchSnapshot: () => new Promise(() => {}) },
    cache: createGithubCache(createMemoryStorage()),
    now: () => 1000,
  });
}
```

Każde istniejące `<App service={…} />` dostaje `github={idleGithub()}`. Na końcu pliku dopisz:

```tsx
describe('App — GitHub', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const status = () => screen.getByRole('status').textContent;
  const refresh = 'Odśwież dane z GitHuba';
  const consol = seedProjects.find((p) => p.id === 'consol')!;
  const idea: Project = {
    ...consol,
    id: 'pomysl',
    name: 'Pomysł',
    links: { repo: null, pr: null, deploy: null },
  };

  function setup(raw = JSON.stringify({ version: 1, projects: [consol, idea] })) {
    const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
    let reply: GithubFetchResult = {
      ok: true,
      snapshot: {
        fetchedAt: 1000,
        commits: [],
        pulls: [{ number: 12, title: 'Spec T06', draft: false, ci: 'passed' }],
        morePulls: false,
      },
    };
    const fetchSnapshot = vi.fn<(ref: RepoRef) => Promise<GithubFetchResult>>(() =>
      Promise.resolve(reply),
    );
    const github = createGithubService({
      client: { fetchSnapshot },
      cache: createGithubCache(storage),
      now: () => 1000,
    });
    render(
      <StrictMode>
        <App service={makeService(storage)} github={github} />
      </StrictMode>,
    );
    return {
      user: userEvent.setup(),
      storage,
      raw,
      asked: () => fetchSnapshot.mock.calls.map(([ref]) => ref.name),
      setReply: (next: GithubFetchResult) => (reply = next),
    };
  }

  it('fetches missing data once on open, silently, only for GitHub repos', async () => {
    const { asked } = setup();
    const card = within(screen.getByRole('article', { name: 'Consol' }));
    expect(await card.findByRole('link', { name: '#12 Spec T06' })).toBeDefined();
    expect(asked()).toEqual(['Consol']);
    expect(status()).toBe('');
    const other = within(screen.getByRole('article', { name: 'Pomysł' }));
    expect(other.queryByRole('heading', { name: 'GitHub' })).toBeNull();
  });

  it('fetches a repo added in the edit form', async () => {
    const { user, asked } = setup();
    await screen.findByRole('link', { name: '#12 Spec T06' });
    await user.click(button('Edytuj Pomysł'));
    await user.type(screen.getByLabelText(/repo/i), 'https://github.com/KokkerStar/Menu');
    await user.click(button('Zapisz'));
    expect(await screen.findAllByRole('link', { name: '#12 Spec T06' })).toHaveLength(2);
    expect(asked()).toEqual(['Consol', 'Menu']);
  });

  it.each<[GithubFetchResult | null, string]>([
    [null, 'Odświeżono dane z GitHuba.'],
    [{ ok: false, reason: 'notFound' }, 'Odświeżono dane z GitHuba. Repo z błędem: 1.'],
    [
      { ok: false, reason: 'network' },
      'Brak połączenia z GitHubem. Pokazuję ostatnio pobrane dane.',
    ],
    [
      { ok: false, reason: 'rateLimited', until: 5000 },
      'GitHub ograniczył liczbę zapytań. Pokazuję ostatnio pobrane dane.',
    ],
  ])('refreshes on demand and reports the result (%j)', async (reply, message) => {
    const { user, storage, raw, asked, setReply } = setup();
    await screen.findByRole('link', { name: '#12 Spec T06' });
    if (reply) setReply(reply);
    await user.click(await screen.findByRole('button', { name: refresh }));
    await screen.findByText(message);
    expect(status()).toBe(message);
    expect(asked()).toEqual(['Consol', 'Consol']);
    expect(document.activeElement).toBe(button(refresh));
    expect(screen.getByRole('link', { name: '#12 Spec T06' })).toBeDefined();
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
    await user.click(button('Eksportuj kopię'));
    expect(vi.mocked(downloadTextFile).mock.calls[0]![1]).not.toContain('Spec T06');
  });

  it('hides the refresh button without repos and on a read error', () => {
    setup(JSON.stringify({ version: 1, projects: [idea] }));
    expect(screen.queryByRole('button', { name: refresh })).toBeNull();
    cleanup();
    const { asked } = setup('{');
    expect(screen.queryByRole('button', { name: refresh })).toBeNull();
    expect(asked()).toEqual([]);
  });
});
```

- [ ] **Krok 2: zielone.** Wskazówki:
  - Zależnością efektu z `refreshStale` jest tekst złożony z `repoKey`, a listę repo efekt czyta z `service.getState()`: nowa tablica przy każdym renderze uruchamiałaby go bez końca.
  - `<li>` PR-ów i commitów mają `key` z `number` i `sha`, więc odświeżenie zachowuje elementy i fokus.
  - W `main.tsx` oba repozytoria danych dzielą jeden wynik `openStorage`.

  Oczekiwane: `npm test` → 253 zielone.
- [ ] **Krok 3: style** (`App.css`): pasek GitHub w zawijanym wierszu pod `BackupPanel`; sekcja na karcie z istniejących `.card__changes` i `.card__section-title`; plakietki CI z istniejących kolorów statusów; `overflow-wrap` dziedziczony z `.card`.

### Zadanie 9: Checki, ręczne sprawdzenie, PR

- [ ] **Krok 1:** `npm run check`. Oczekiwane: typecheck 0, lint 0/0, Prettier OK, 253 testy zielone, build OK.
- [ ] **Krok 2:** `npm run dev`; sprawdź punkt „`npm run dev`” z kryteriów akceptacji i opisz wynik w raporcie. Limit 60 zapytań na godzinę dotyczy też tych prób. Blokadę obejrzysz bez zużywania limitu, wpisując w konsoli i odświeżając stronę:

```js
const key = 'consol.github.v1';
const data = JSON.parse(localStorage.getItem(key));
data.blockedUntil = Date.now() + 600000;
localStorage.setItem(key, JSON.stringify(data));
```

- [ ] **Krok 3:** commit, `git push -u origin t06-github-data`, PR do `main` z szablonu (raport + pakiet). Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
