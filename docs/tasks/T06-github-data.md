# T06 — Dane z GitHuba na kartach

## Status

done · zmergowane w PR #13 (2026-12-23) · zaakceptowane przez Dawida 2026-12-23 · plan: [`T06-github-data.plan.md`](T06-github-data.plan.md)

## Cel

Karta projektu z publicznym repo na GitHubie sama pokazuje otwarte PR-y, ostatnie commity i wynik CI, więc widzę stan prac bez wchodzenia do repo. Bez sieci karta działa jak dotąd i pokazuje ostatnio pobrane dane. Przy okazji zamykamy dwie luki z review T05: stary komunikat obok błędu pliku i zgubiony fokus na „Eksportuj kopię”.

## Kontekst

- Zakres, warstwy, model danych: `PLAN.md` (D5, D9, D10, D14, D16, D17).
- Stan wyjściowy: T05 na `main` (PR #11).
- Źródło luk: [review PR #11](https://github.com/KokkerStar/Consol/pull/11#issuecomment-8011530337), „Odstępstwa i ryzyka”.
- „Okno” = karta przeglądarki z otwartym Consolem. „Dane GitHub” = jeden komplet: commity, PR-y i ich CI dla jednego repo.
- Fakty o API, na których stoi projekt:
  - Bez logowania limit to [60 zapytań na godzinę na adres IP](https://docs.github.com/en/rest/using-the-rest-api/rate-limits-for-the-rest-api). Jedno repo = 3 zapytania, więc 5 projektów = 15.
  - Odpowiedź `304` oszczędza limit [tylko przy zapytaniach z logowaniem](https://docs.github.com/en/rest/using-the-rest-api/best-practices-for-using-the-rest-api), więc ETagów nie obsługujemy. Ta sama strona zaleca zapytania po kolei.
  - CORS jest otwarty, a nagłówki limitu są widoczne dla przeglądarki (sprawdzone 2026-12-23).
  - CI w Consolu działa tylko na PR-ach, więc merge commity na `main` nie mają wyniku. Dlatego wynik CI stoi przy konkretnym commicie lub PR-ze, a jego brak jest normalny.
- Skille: `tdd` (domain, storage, github, app), `frontend-design` i `vercel-react-best-practices` (ui), `web-design-guidelines` przed PR.

## Kroki

1. **UI, luki z T05:** `BackupPanel`, `App`.
2. **Domena:** `github.ts`.
3. **Storage:** `githubCache.ts`.
4. **GitHub:** `githubClient.ts`.
5. **App:** `githubService.ts`.
6. **UI:** `GithubSection`, `GithubBar`, podłączenie w `ProjectCard`, `App` i `main.tsx`, style.
7. **Checki i PR:** `npm run check` zielone; gałąź `t06-github-data`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

Treść testów i wskazówki: [`T06-github-data.plan.md`](T06-github-data.plan.md).

## Kontrakty

### `src/domain/github.ts` (nowy)

```ts
export type RepoRef = { owner: string; name: string };
export type CiState = 'passed' | 'failed' | 'running';

export type GithubCommit = { sha: string; title: string; date: number; ci: CiState | null };
export type GithubPull = { number: number; title: string; draft: boolean; ci: CiState | null };

export type GithubSnapshot = {
  fetchedAt: number;       // epoch ms
  commits: GithubCommit[]; // najnowsze pierwsze, maks. 3, gałąź domyślna
  pulls: GithubPull[];     // otwarte, najnowsze pierwsze, maks. 3
  morePulls: boolean;      // jest więcej otwartych PR-ów niż w `pulls`
};

export type WorkflowRun = {
  workflowId: number;
  event: string;
  runNumber: number;
  headSha: string;
  status: string;
  conclusion: string | null;
};

export function parseRepoRef(url: string | null): RepoRef | null;
/** 'owner/name' małymi literami: klucz cache i porównań. */
export function repoKey(ref: RepoRef): string;
/** Repo z listy projektów, w kolejności tablicy (sortProjects), każde raz. */
export function projectRepos(projects: readonly Project[]): RepoRef[];
export function commitTitle(message: string): string;
export function ciStateFor(sha: string, runs: readonly WorkflowRun[]): CiState | null;
export function isStale(snapshot: GithubSnapshot | null, now: number): boolean;
/** 'HH:MM', czas lokalny. */
export function formatLocalTime(date: Date): string;
export function parseSnapshot(value: unknown): GithubSnapshot | null;
```

- `parseRepoRef`: tylko `https:` i host `github.com` lub `www.github.com`, bierze dwa pierwsze segmenty ścieżki, obcina końcówkę `.git`. `owner` pasuje do `[A-Za-z0-9-]{1,39}`, `name` do `[A-Za-z0-9._-]{1,100}` i jest różne od `.` i `..`. Inaczej `null`.
- `commitTitle`: pierwsza linia, przycięta. Dla `Merge pull request #N from …` z niepustą dalszą treścią: jej pierwsza niepusta linia + ` (#N)`. Wynik maks. 200 znaków, pusty → `(bez opisu)`.
- `ciStateFor`: z przebiegów o tym `headSha` bierze najwyższy `runNumber` dla każdej pary `workflowId` + `event`, potem pierwszy pasujący wiersz:

| Wybrane przebiegi | Wynik |
| ----------------- | ----- |
| któryś ma `conclusion` `failure`, `timed_out`, `startup_failure`, `cancelled` lub `action_required` | `failed` |
| któryś ma `status` inny niż `completed` | `running` |
| któryś ma `conclusion` `success` | `passed` |
| brak przebiegów albo same pozostałe (`skipped`, `neutral`, `stale`) | `null` |

- `isStale`: `null`, wiek ≥ 30 min albo `fetchedAt` w przyszłości → `true`.
- `parseSnapshot`: pełna walidacja kształtu; `sha` pasuje do `[0-9a-f]{40}`, `number` to dodatnia liczba całkowita, listy maks. 3. Cokolwiek innego → `null`.

### `src/storage/githubCache.ts` (nowy)

```ts
export const GITHUB_CACHE_KEY = 'consol.github.v1';
export type GithubCacheData = {
  blockedUntil: number | null;                   // limit GitHuba: do kiedy nie pytamy
  snapshots: ReadonlyMap<string, GithubSnapshot>; // klucz z repoKey
};
export type GithubCache = {
  load(): GithubCacheData;
  save(data: GithubCacheData): boolean;
};
export function createGithubCache(storage: StorageLike): GithubCache;
```

Zapis: `{ version: 1, blockedUntil, snapshots: { [key]: GithubSnapshot } }`. `load` nigdy nie rzuca: brak klucza, zły JSON, obca wersja lub zablokowany storage → pusty cache; uszkodzony pojedynczy wpis jest pomijany. Cache wolno nadpisać zawsze, bo da się go pobrać ponownie (inaczej niż `consol.projects.v1`).

### `src/github/githubClient.ts` (nowy)

```ts
export type GithubFetchResult =
  | { ok: true; snapshot: GithubSnapshot }
  | { ok: false; reason: 'notFound' | 'network' | 'failed' }
  | { ok: false; reason: 'rateLimited'; until: number }; // epoch ms

export type GithubClient = { fetchSnapshot(ref: RepoRef): Promise<GithubFetchResult> };
export function createGithubClient(deps: { fetch: typeof fetch; now: () => number }): GithubClient;
```

Trzy zapytania `GET` do `https://api.github.com/repos/{owner}/{name}`, po kolei; pierwszy błąd kończy pobieranie tego repo:

1. `/commits?per_page=3` (`409` = puste repo → `commits: []`; data z `commit.committer.date`)
2. `/pulls?state=open&per_page=4` (czwarty wynik tylko ustawia `morePulls`)
3. `/actions/runs?per_page=30&exclude_pull_requests=true` (`head_sha` commitów i `head.sha` PR-ów)

Opcje: `credentials: 'omit'`, `signal: AbortSignal.timeout(10_000)`, bez własnych nagłówków (zapytanie zostaje proste, bez preflightu). `fetchSnapshot` nigdy nie odrzuca Promise:

| Odpowiedź | Wynik |
| --------- | ----- |
| `429`, albo `403` z `x-ratelimit-remaining: 0` lub `retry-after` | `rateLimited`; `until` z `retry-after` (sekundy od teraz), inaczej z `x-ratelimit-reset` (epoch s), inaczej teraz + 60 s |
| `404` | `notFound` |
| `fetch` rzuca (brak sieci, limit czasu) | `network` |
| inny błąd HTTP, zły JSON albo nieoczekiwany kształt | `failed` |

### `src/app/githubService.ts` (nowy)

```ts
export type RepoError = 'notFound' | 'network' | 'failed';
export type GithubEntry = { snapshot: GithubSnapshot | null; error: RepoError | null };
export type GithubState = {
  entries: ReadonlyMap<string, GithubEntry>; // klucz z repoKey
  loading: boolean;
  blockedUntil: number | null;
};
export type RefreshSummary = {
  updated: number;
  failed: number;
  stopped: 'network' | 'rateLimited' | null;
};

export type GithubService = {
  getState(): GithubState; // ta sama referencja aż do zmiany (useSyncExternalStore)
  subscribe(listener: () => void): () => void;
  /** Pobiera repo bez danych i z danymi starszymi niż 30 min. */
  refreshStale(repos: readonly RepoRef[]): Promise<RefreshSummary>;
  /** Pobiera wszystkie podane repo. */
  refreshAll(repos: readonly RepoRef[]): Promise<RefreshSummary>;
  /** Wczytuje cache po zmianie w innym oknie; nie pyta sieci. */
  reload(): void;
};

export function createGithubService(deps: {
  client: GithubClient;
  cache: GithubCache;
  now: () => number;
}): GithubService;
```

- Start: stan z cache, bez sieci.
- Jedna kolejka na okno, jedno repo naraz. Wywołanie w trakcie dokłada repo, których w kolejce nie ma, i zwraca Promise tej samej kolejki. `loading` trwa od pierwszego do ostatniego repo; gdy nie ma czego pobrać, sieć i `loading` zostają nietknięte.
- Każdy sukces od razu trafia do stanu i cache. Przed zapisem cache jest czytany na świeżo, a podmieniany tylko wpis tego repo, więc dwa okna nie kasują sobie danych. Nieudany zapis cache nie jest błędem: dane zostają w stanie.
- Błąd repo zostawia poprzedni `snapshot` i ustawia `error`; sukces czyści `error`. `refreshStale` pomija repo, dla którego próba w tym oknie nie powiodła się w ostatnich 30 min.
- `network` i `rateLimited` kończą całą kolejkę. `network` ustawia `error` tylko repo, na którym wystąpił; `rateLimited` nie ustawia `error`, tylko `blockedUntil` w stanie i cache.
- Dopóki `now() < blockedUntil`, oba odświeżenia zwracają `stopped: 'rateLimited'` bez zapytań. Pierwszy sukces po tym czasie czyści `blockedUntil`.

### UI

**`GithubSection({ repo, entry }: { repo: RepoRef; entry: GithubEntry | null })`** — sekcja „GitHub” na karcie, pod „Ostatnimi zmianami”, tylko do odczytu:

- „Otwarte PR-y”: `#{number} {title}` jako link, „szkic” przy `draft`, wynik CI; brak → „Brak otwartych PR-ów”. `morePulls` → link „Wszystkie PR-y” do `/pulls`.
- „Ostatnie commity”: data lokalna `YYYY-MM-DD`, tytuł jako link, wynik CI; brak → „Brak commitów”.
- Wynik CI to tekst „CI OK”, „CI: błąd” albo „CI w toku” z kolorem jako dodatkiem; `null` → nic.
- Na dole „Stan z {YYYY-MM-DD HH:MM}”, czas lokalny.
- Adresy składamy z `repo` i `number` / `sha` (`https://github.com/{owner}/{name}/pull/{number}`, `/commit/{sha}`), nie z odpowiedzi API. Link otwiera nową kartę z `rel="noopener noreferrer"`.
- Bez danych i bez błędu: „Brak pobranych danych.”. Błąd stoi nad ostatnimi danymi, jeśli są:

| `error` | Tekst |
| ------- | ----- |
| `notFound` | „Nie znaleziono repo. Jest prywatne albo adres jest błędny.” |
| `network` | „Brak połączenia z GitHubem.” |
| `failed` | „GitHub zwrócił błąd. Spróbuj ponownie później.” |

**`ProjectCard`** — nowy opcjonalny prop `children?: ReactNode`, renderowany między „Ostatnimi zmianami” a stopką (w trybie edycji ukryty razem z resztą treści). Karta bez linku do repo na GitHubie nie ma sekcji.

**`GithubBar({ loading, blockedUntil, onRefresh })`** — `<section aria-label="GitHub">` z przyciskiem „Odśwież dane z GitHuba”. W trakcie: tekst „Pobieram dane…”, `aria-disabled="true"`, klik nic nie robi, fokus zostaje. Przy `blockedUntil !== null` obok tekst „Limit zapytań GitHuba. Kolejna próba możliwa po {HH:MM}.”.

**`App`** — nowy prop `github: GithubService`:

- `GithubBar` stoi za `BackupPanel`, tylko w stanie `ready` i gdy jest co najmniej jedno repo z GitHuba.
- Po otwarciu i po każdej zmianie zestawu repo (dodany link, import kopii) woła `refreshStale`; ciche, bez zmian w `role="status"`. Podwójny efekt w `StrictMode` nie podwaja zapytań.
- Przycisk woła `refreshAll`, a wynik trafia do istniejącego `role="status"`, pierwszy pasujący wiersz:

| Wynik | Tekst |
| ----- | ----- |
| `stopped: 'rateLimited'` | „GitHub ograniczył liczbę zapytań. Pokazuję ostatnio pobrane dane.” |
| `stopped: 'network'` | „Brak połączenia z GitHubem. Pokazuję ostatnio pobrane dane.” |
| `failed > 0` | „Odświeżono dane z GitHuba. Repo z błędem: {failed}.” |
| pozostałe | „Odświeżono dane z GitHuba.” |

**`main.tsx`** — składa klienta (`fetch: (...args) => window.fetch(...args)`), cache i serwis; zdarzenie `storage` z kluczem `GITHUB_CACHE_KEY` albo `null` woła `reload`.

**`BackupPanel`, luki z T05**

- Nowy prop `onAttempt: () => void`, wołany przy wyborze pliku i przy zablokowaniu importu przez otwarty formularz. `App` czyści w nim `role="status"`.
- „Eksportuj kopię” jest zawsze tym samym elementem DOM. Przy `boardCount: null` ma `aria-disabled="true"`, a klik nic nie robi; fokus zostaje na nim, gdy inne okno uszkodzi zapis. Zastępuje to regułę „tylko gdy `boardCount !== null`” z T05.

**`App.css`** — sekcja GitHub spokojniejsza niż ręczne pola karty; tytuły bez spacji zawijają się; kontrast tekstów CI ≥ 4.5:1.

## Pliki

Utwórz:

- `src/domain/github.ts`, `src/domain/github.test.ts`
- `src/storage/githubCache.ts`, `src/storage/githubCache.test.ts`
- `src/github/githubClient.ts`, `src/github/githubClient.test.ts`
- `src/app/githubService.ts`, `src/app/githubService.test.ts`
- `src/ui/GithubSection.tsx`, `src/ui/GithubSection.test.tsx`
- `src/ui/GithubBar.tsx`

Zmień:

- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`
- `src/ui/BackupPanel.tsx`, `src/ui/BackupPanel.test.tsx`
- `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`
- `src/main.tsx`

Pozostałe pliki repo bez zmian (w tym `src/app/projectService.ts`, `src/domain/project.ts`, `src/domain/backup.ts`, `package.json`).

## Ograniczenia

- Bez nowych zależności, bez tokenu i logowania. Do GitHuba trafiają wyłącznie `owner` i `name` z linku repo.
- `Project` i kopia JSON bez zmian: dane GitHub żyją tylko w swoim cache.
- `src/github/` importuje tylko `domain`; `ui` nie importuje `src/github/` ani `src/storage/`.
- Testy nie łączą się z siecią: klient dostaje podstawiony `fetch`, serwis i `App` podstawionego klienta.
- Istniejące testy zostają. Wyjątki: nowe wymagane propsy (`github` w `App`, `onAttempt` w `BackupPanel`) dopisane w renderowaniu oraz asercja o braku „Eksportuj kopię” zmieniona na `aria-disabled="true"`.
- Poza zakresem: prywatne repo, odświeżanie w tle co jakiś czas, CI spoza GitHub Actions, automatyczne wpisy w „Ostatnich zmianach”, inne serwisy niż GitHub.

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test domeny, `parseRepoRef`: `https://github.com/KokkerStar/Consol`, wersje z `/`, `.git`, `/pull/11` i `www.` → to samo repo; `null`, `http:`, `https://gitlab.com/a/b`, `https://github.com.evil.pl/a/b`, `https://github.com/a` i `https://github.com/a/%2e%2e` → `null`. `projectRepos` zwraca repo różniące się wielkością liter raz.
- [ ] Test domeny, `commitTitle`: merge PR-a → `feat: JSON backup… (#11)`; zwykły wieloliniowy commit → pierwsza linia; pusty → `(bez opisu)`.
- [ ] Test domeny, `ciStateFor`: każdy wiersz tabeli; nowszy udany przebieg przykrywa starszy błąd tego samego workflow i zdarzenia; błąd innego workflow daje `failed`.
- [ ] Test cache: obieg zapis–odczyt; `'{'`, obca wersja i storage, który rzuca → pusty cache bez wyjątku; jeden zły wpis nie kasuje pozostałych.
- [ ] Test klienta: poprawne odpowiedzi → pełny `GithubSnapshot`, dokładnie 3 zapytania po kolei pod podane adresy; 4 PR-y → 3 i `morePulls: true`; `409` → puste commity; każdy wiersz tabeli błędów, w tym trzy źródła `until`; zwykłe `403` → `failed`.
- [ ] Test serwisu: świeże dane → zero zapytań w `refreshStale`, a `refreshAll` pobiera; dane sprzed 30 min → pobranie; dwa równoczesne `refreshStale` → jedno pobranie na repo; repo dołożone w trakcie zostaje pobrane.
- [ ] Test serwisu, błędy: `notFound` zostawia stare dane i idzie do następnego repo; `network` i `rateLimited` kończą kolejkę; po `rateLimited` nowy serwis na tym samym cache nie pyta do `blockedUntil`; dwa serwisy na jednym cache zachowują nawzajem swoje wpisy.
- [ ] Test `GithubSection`: linki złożone z `repo`, teksty CI, „szkic”, puste listy, każdy tekst błędu razem ze starymi danymi.
- [ ] Test `App`: otwarcie pobiera brakujące dane bez zmiany `role="status"`; zapis linku repo w edycji pobiera to repo; projekt bez repo nie ma sekcji „GitHub”; przycisk → status z tabeli i fokus nadal na przycisku; `consol.projects.v1` bez zmian po odświeżeniu, a eksport nie zawiera danych GitHub.
- [ ] Test `App`, luki z T05: po udanym imporcie wybór złego pliku → `role="alert"` z błędem i pusty `role="status"`; fokus na „Eksportuj kopię”, storage uszkodzony, `refresh` → fokus na tym samym przycisku z `aria-disabled="true"`.
- [ ] `npm run dev` (opis w raporcie): prawdziwe dane Consola zgodne z GitHubem; tryb offline w narzędziach przeglądarki → karty z ostatnimi danymi i komunikat; odświeżenie strony w ciągu 30 min → zero zapytań o repo, których dane już są; drugie okno dostaje nowe dane bez odświeżania; całość klawiaturą z widocznym fokusem; 360 px bez poziomego przewijania.
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

## Review Focus

- Awaria GitHuba, sieci lub cache nigdy nie blokuje tablicy, edycji ani kopii.
- Żadna ścieżka T06 nie zapisuje `consol.projects.v1`.
- Limit: brak pętli zapytań w efektach `App`, brak zapytań przed `blockedUntil`, jedna kolejka na okno.
- Tekst z API trafia do widoku wyłącznie jako tekst Reacta, a adresy powstają ze sprawdzonych części.
- Komunikat błędu nigdy nie udaje świeżych danych: „Stan z …” zawsze pokazuje czas ostatniego udanego pobrania.
