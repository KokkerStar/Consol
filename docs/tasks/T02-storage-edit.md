# T02 — Zapis lokalny i edycja karty

## Status

done · zmergowane w PR #5 (2026-12-23) · zaakceptowane przez Dawida 2026-12-20 · plan: [`T02-storage-edit.plan.md`](T02-storage-edit.plan.md)

## Cel

Dane projektów żyją w `localStorage` i zostają po odświeżeniu: pierwsze uruchomienie zapisuje dane startowe, kolejne czytają wyłącznie zapis. Każdą kartę da się edytować w miejscu (status, etap, następny krok, linki, notatki, nowy wpis „Ostatnich zmian”), a uszkodzony zapis kończy się komunikatem zamiast nadpisania danymi startowymi.

## Kontekst

- Zakres, architektura, model danych, przypadki brzegowe: `PLAN.md` (D4, D5, D9).
- Stan wyjściowy: T01 na `main` (`src/domain/project.ts`, `seedProjects.ts`, `src/ui/`); `src/storage/` i `src/app/` to puste moduły.
- Uwagi z review T01 do zabrania tutaj: `afterEach(cleanup)` w `App.test.tsx` i `aria-labelledby` zamiast `aria-label` w sekcji „Ostatnie zmiany” (`ProjectCard.tsx:55`).
- Środowisko i zasady jakości: `AGENTS.md`. Skille: `tdd` (domain, storage, app), `frontend-design` i `vercel-react-best-practices` (ui), `web-design-guidelines` przed PR.

## Kroki

Szczegóły i treść testów: [`T02-storage-edit.plan.md`](T02-storage-edit.plan.md). Kolejność warstw, każda w cyklu TDD (testy czerwone → zielone):

1. **Domena:** `LIMITS`, `projectEdit.ts`, `parseProjects.ts`.
2. **Storage:** `projectRepository.ts`.
3. **App:** `projectService.ts`.
4. **UI:** `ProjectEditForm`, edycja w `ProjectCard`, `App` na serwisie, `main.tsx`.
5. **Checki i PR:** `npm run check` zielone; gałąź `t02-storage-edit`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

## Kontrakty

### `src/domain/project.ts` (dopisz)

```ts
export const LIMITS = {
  name: 60,
  stage: 120,
  nextStep: 200,
  notes: 2000,
  changeText: 200,
  recentChanges: 10,
} as const;
```

### `src/domain/projectEdit.ts` (nowy)

```ts
/** Surowe wartości formularza edycji. Pusty tekst = brak. */
export type ProjectEditInput = {
  status: ProjectStatus;
  stage: string;
  nextStep: string;
  notes: string;
  links: { repo: string; pr: string; deploy: string };
  newChange: string; // '' = bez nowego wpisu
};

export type EditField = 'stage' | 'nextStep' | 'notes' | 'repo' | 'pr' | 'deploy' | 'newChange';
export type EditError = 'tooLong' | 'notHttps';
export type EditErrors = Partial<Record<EditField, EditError>>;
export type EditResult = { ok: true; project: Project } | { ok: false; errors: EditErrors };

/** Wartości startowe formularza: linki null → '', newChange ''. */
export function toEditInput(project: Project): ProjectEditInput;

/** Waliduje i stosuje edycję; projekt wejściowy bez zmian. */
export function applyProjectEdit(
  project: Project,
  input: ProjectEditInput,
  ctx: { now: number; today: string }, // today: 'YYYY-MM-DD'
): EditResult;

/** Data lokalna 'YYYY-MM-DD' (getFullYear / getMonth / getDate, z zerami wiodącymi). */
export function formatLocalDate(date: Date): string;
```

Reguły `applyProjectEdit`:

- Każdy tekst przycięty (`trim`) przed walidacją i zapisem; długość liczona po przycięciu wg `LIMITS` (`newChange` → `changeText`). Za długi → `'tooLong'`.
- Link: pusty po przycięciu → `null`; w przeciwnym razie musi przejść `safeHttpsUrl`, inaczej `'notHttps'`.
- Wszystkie błędy zbierane naraz; przy jakimkolwiek błędzie `{ ok: false, errors }`.
- `newChange` niepusty → `{ date: today, text }` na początek `recentChanges`, potem obcięcie do `LIMITS.recentChanges` (odpada najstarszy z końca). Pusty → `recentChanges` bez zmian.
- `updatedAt = now`; `id` i `name` bez zmian.

### `src/domain/parseProjects.ts` (nowy)

```ts
/** Pełna walidacja listy projektów (zapis, później import T05). Błąd w dowolnym elemencie → null. */
export function parseProjects(value: unknown): Project[] | null;
```

Element jest poprawny, gdy: jest obiektem z wszystkimi polami `Project`; `id` pasuje do `/^[a-z0-9-]+$/` i jest unikalne w liście; `name` po przycięciu ma 1–`LIMITS.name` znaków; `status` należy do `STATUS_ORDER`; `stage`, `nextStep`, `notes` to stringi w limitach; `recentChanges` to tablica do `LIMITS.recentChanges` wpisów z `date` pasującym do `/^\d{4}-\d{2}-\d{2}$/` i `text` o długości 1–`LIMITS.changeText`; każdy link to `null` albo string, dla którego `safeHttpsUrl` zwraca adres; `updatedAt` to skończona liczba. Wynik zawiera tylko pola `Project` (nadmiarowe klucze pominięte). `[]` → `[]`.

### `src/storage/projectRepository.ts` (nowy)

```ts
import type { Project } from '../domain/project';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export const STORAGE_KEY = 'consol.projects.v1';

/** 'ok' niesie surową listę z koperty; walidację robi app przez parseProjects. */
export type LoadResult = { kind: 'empty' } | { kind: 'ok'; projects: unknown } | { kind: 'error' };

export type ProjectRepository = {
  load(): LoadResult;
  /** Zapisuje `{ version: 1, projects }` jako JSON; false, gdy setItem rzuci wyjątek. */
  save(projects: readonly Project[]): boolean;
};

export function createProjectRepository(storage: StorageLike): ProjectRepository;

/** Pamięć na Map — do testów. */
export function createMemoryStorage(initial?: Record<string, string>): StorageLike;
```

`load`: brak klucza → `empty`; wyjątek z `getItem`, błędny JSON albo koperta inna niż obiekt z `version: 1` i tablicą `projects` → `error`. Storage importuje z domeny tylko typ `Project`.

### `src/app/projectService.ts` (nowy)

```ts
export type ServiceState = { kind: 'ready'; projects: readonly Project[] } | { kind: 'error' };

export type UpdateResult =
  | { ok: true }
  | { ok: false; reason: 'invalid'; errors: EditErrors }
  | { ok: false; reason: 'saveFailed' }
  | { ok: false; reason: 'notFound' };

export type ProjectService = {
  /** Ta sama referencja aż do następnej udanej zmiany (pod useSyncExternalStore). */
  getState(): ServiceState;
  subscribe(listener: () => void): () => void;
  updateProject(id: string, input: ProjectEditInput): UpdateResult;
};

export function createProjectService(deps: {
  repository: ProjectRepository;
  seed: readonly Project[];
  now: () => number;
  today: () => string;
}): ProjectService;
```

- Start: `empty` → `save(seed)` i stan `ready` z kopią `seed` (także gdy zapis się nie uda); `ok` + `parseProjects` zwraca listę → `ready`; `error` albo `parseProjects` → `null` → stan `error` bez żadnego `save`.
- `updateProject`: stan `error` albo brak `id` → `notFound`; błąd walidacji → `invalid`; `save` → `false` → `saveFailed`. Przy każdym niepowodzeniu stan i storage bez zmian, bez powiadomień. Sukces: nowa tablica z podmienionym projektem, nowy obiekt stanu, każdy słuchacz wywołany raz.

### UI

- `src/main.tsx` składa: `createProjectRepository(window.localStorage)` → `createProjectService({ repository, seed: seedProjects, now: () => Date.now(), today: () => formatLocalDate(new Date()) })` → `<App service={service} />`.
- `App({ service }: { service: ProjectService })` — stan przez `useSyncExternalStore(service.subscribe, service.getState)`. `ready`: nagłówek i tablica jak w T01, każda karta dostaje `onSave={(input) => service.updateProject(project.id, input)}`. `error`: pod nagłówkiem `<p role="alert">` z tekstem „Nie udało się odczytać zapisanych danych. Dane w przeglądarce zostały bez zmian.”, bez tablicy.
- `ProjectCard({ project, onSave }: { project: Project; onSave: (input: ProjectEditInput) => UpdateResult })`:
  - Widok jak w T01 plus wiersz „Notatki” w `<dl>` tylko dla niepustych notatek (`white-space: pre-wrap`) i przycisk „Edytuj” z `aria-label="Edytuj {name}"`.
  - Sekcja „Ostatnie zmiany”: `aria-labelledby` wskazujące `<h3>` (id z `project.id`).
  - „Edytuj” → w miejscu `<dl>`, zmian, linków i przycisku pojawia się `ProjectEditForm` (nagłówek karty zostaje); fokus na polu „Status”.
  - Po zapisie z `ok: true` albo anulowaniu karta wraca do widoku, fokus na przycisk „Edytuj”.
- `ProjectEditForm({ project, onSave, onDone })` — `<form noValidate aria-label="Edycja: {name}">` z polami (każde z widoczną `<label>`), wartości startowe z `toEditInput`:
  - „Status” — `<select>`, opcje `STATUS_LABELS` w kolejności `STATUS_ORDER`.
  - „Etap”, „Następny krok” — `<input type="text">` z `maxLength` z `LIMITS`.
  - „Repo”, „PR”, „Wdrożenie” — `<input type="text" inputMode="url">`, placeholder `https://…`.
  - „Notatki” — `<textarea>` z `maxLength={LIMITS.notes}`.
  - „Nowy wpis w Ostatnich zmianach” — `<input type="text">` z `maxLength={LIMITS.changeText}`.
  - Przyciski „Zapisz” (`type="submit"`) i „Anuluj” (`type="button"`); `Escape` w formularzu działa jak „Anuluj”.
  - `invalid`: pod polem komunikat (`tooLong` → „Za długi tekst (maks. N znaków).”, `notHttps` → „Adres musi zaczynać się od https://”), pole z `aria-invalid="true"` i `aria-describedby` na komunikat; fokus na pierwsze błędne pole w kolejności formularza; wpisane wartości zostają.
  - `saveFailed`: `<p role="alert">` „Nie udało się zapisać zmian. Spróbuj ponownie.”; formularz zostaje otwarty z wpisanymi wartościami.

## Pliki

Utwórz:

- `src/domain/projectEdit.ts`, `src/domain/projectEdit.test.ts`
- `src/domain/parseProjects.ts`, `src/domain/parseProjects.test.ts`
- `src/storage/projectRepository.ts`, `src/storage/projectRepository.test.ts`
- `src/app/projectService.ts`, `src/app/projectService.test.ts`
- `src/ui/ProjectEditForm.tsx`, `src/ui/ProjectEditForm.test.tsx`

Zmień:

- `src/domain/project.ts` (tylko `LIMITS`)
- `src/main.tsx`
- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`
- `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`

Usuń: `src/storage/index.ts`, `src/app/index.ts`.

Pozostałe pliki repo bez zmian (w tym `package.json`, `package-lock.json`, `seedProjects.ts`).

## Ograniczenia

- Bez nowych zależności.
- Warstwy: `domain` bez Reacta, storage i `Date`/`Date.now()` (wyjątek: `formatLocalDate` przyjmuje gotowy `Date`); `storage` importuje z domeny tylko typ `Project`; `ui` nie importuje `storage` (poza testami); `window.localStorage` pojawia się tylko w `main.tsx`.
- Testy komponentów: `// @vitest-environment jsdom`, `afterEach(cleanup)` w każdym pliku `*.test.tsx`, interakcje przez `@testing-library/user-event`.
- Testy storage i serwisu na `createMemoryStorage` (bez `jsdom`); błędy zapisu i odczytu przez storage, którego `setItem` / `getItem` rzuca wyjątek.
- Teksty UI po polsku wpisane w komponentach (D7); komunikaty walidacji mapowane z kodów `EditError` w UI.
- Wygląd wg `PLAN.md` → „Wygląd”: pola i przyciski w kolorach z istniejących custom properties, widoczny fokus `--color-focus`, cele dotyku ≥ 44 px wysokości, formularz bez poziomego przewijania przy 360 px.

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test `applyProjectEdit`, poprawna edycja: tekst z białymi znakami przycięty; link `''` → `null`; `newChange: '  T02 gotowe '` przy `today: '2026-12-20'` → pierwszy wpis `{ date: '2026-12-20', text: 'T02 gotowe' }`; `updatedAt` = `now`; `id`, `name` bez zmian; projekt wejściowy głęboko równy kopii sprzed wywołania.
- [ ] Test `applyProjectEdit`: `newChange` z samych spacji → `recentChanges` bez zmian; 10 wpisów + nowy → 10 wpisów, nowy pierwszy, dawny ostatni usunięty.
- [ ] Test `applyProjectEdit`, limity: `stage` 120 znaków → `ok`, 121 → `errors.stage === 'tooLong'`; `notes` 2001 → `'tooLong'`.
- [ ] Test `applyProjectEdit`, linki: `repo: 'http://x.pl'`, `pr: 'javascript:alert(1)'`, `deploy: 'nie-url'` → jeden wynik z trzema błędami `'notHttps'`.
- [ ] Test `toEditInput`: linki `null` → `''`; `applyProjectEdit(p, toEditInput(p), ctx)` → projekt równy `p` poza `updatedAt`.
- [ ] Test `formatLocalDate(new Date(2026, 0, 5, 23, 59))` → `'2026-01-05'`.
- [ ] Test `parseProjects`: `JSON.parse(JSON.stringify(seedProjects))` → równe `seedProjects`; `[]` → `[]`; `null`, `{}`, `'x'` → `null`; lista z jednym wadliwym elementem → `null` dla każdego przypadku: brak pola `notes`, `status: 'paused'`, zduplikowane `id`, `id: 'Menu X'`, `name: '  '`, `stage` 121 znaków, 11 wpisów zmian, `date: '19.12.2026'`, `links.repo: 'http://x.pl'`, `updatedAt: '1'`.
- [ ] Test repozytorium: pusty storage → `empty`; `save` → `true`, potem `load` → `ok` z równą listą, a surowa wartość pod `consol.projects.v1` to `{ version: 1, projects }`; wartości `'{zły'`, `'{"version":2,"projects":[]}'`, `'{"version":1}'` → `error`; `getItem` rzuca → `error`; `setItem` rzuca → `save` zwraca `false`.
- [ ] Test serwisu, start: pusty storage → `ready` z danymi startowymi i zapisany klucz; zapis z jednym poprawnym projektem → `ready` z tym projektem; zapis `'{'` oraz zapis z wadliwym projektem → `error`, a surowa wartość w storage identyczna jak przed startem.
- [ ] Test serwisu, edycja: poprawna → `{ ok: true }`, nowy stan z edytowanym projektem, storage zaktualizowany, słuchacz wywołany raz; dwa `getState()` bez zmian między nimi → ta sama referencja; błąd walidacji → `invalid` z błędami, stan i storage bez zmian, słuchacz niewywołany; nieznane `id` → `notFound`; `setItem` rzuca → `saveFailed`, stan bez zmian; po `unsubscribe` słuchacz niewywołany.
- [ ] Test `ProjectCard` (jsdom): niepuste notatki → widać „Notatki” i treść; puste → brak „Notatki”; region „Ostatnie zmiany” dostępny po nazwie z `<h3>`; „Edytuj Menu” → formularz z fokusem na „Status” i polem „Etap” z bieżącą wartością; „Anuluj” i `Escape` → widok bez wywołania `onSave`, fokus na „Edytuj Menu”.
- [ ] Test `ProjectEditForm` / `ProjectCard` (jsdom): zmiana etapu i wpisanie nowego wpisu, „Zapisz” → `onSave` wywołany raz z oczekiwanym `ProjectEditInput`; wynik `ok` → widok i fokus na „Edytuj Menu”; wynik `invalid` z `{ repo: 'notHttps' }` → tekst „Adres musi zaczynać się od https://”, pole „Repo” z `aria-invalid="true"` i fokusem, formularz otwarty; wynik `saveFailed` → alert „Nie udało się zapisać zmian. Spróbuj ponownie.”.
- [ ] Test `App` (jsdom, `afterEach(cleanup)`): serwis na pustej pamięci → `<h2>` w kolejności `Consol, Kapitał i budżet, Menu, Ideas, Learnter`; zapis `'{'` → alert „Nie udało się odczytać zapisanych danych…” i brak `<h2>`; edycja etapu Menu przez UI → karta pokazuje nowy etap, a nowy serwis na tej samej pamięci (symulacja odświeżenia) też go pokazuje.
- [ ] `npm run dev` (opis w raporcie): edycja Menu, odświeżenie → zmiany zostają; cała edycja samą klawiaturą (Tab, Enter, Escape) z widocznym fokusem; przy 360 px formularz bez poziomego przewijania.
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

## Review Focus

- Uszkodzony zapis nigdy nie jest nadpisywany: żaden `save` w ścieżce `error`, w tym przy nieudanej edycji.
- `getState` zwraca stabilną referencję (brak pętli renderowania z `useSyncExternalStore`).
- Link spoza `https:` nie przechodzi ani przez edycję, ani przez odczyt zapisu.
- Fokus: wejście w edycję, powrót po zapisie / anulowaniu, pierwsze błędne pole.
- Kierunek zależności warstw i `window.localStorage` tylko w `main.tsx`.
