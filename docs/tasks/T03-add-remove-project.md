# T03 — Dodawanie i usuwanie projektu

## Status

done · zmergowane w PR #7 (2026-12-23) · zaakceptowane przez Dawida 2026-12-23 · plan: [`T03-add-remove-project.plan.md`](T03-add-remove-project.plan.md)

## Cel

Nowy pomysł trafia na tablicę po wpisaniu samej nazwy, a zbędny projekt znika po potwierdzeniu. Przy okazji zamykamy dwie luki z review T02: zapis z jednej karty przeglądarki nie kasuje zmian z drugiej, a zablokowany `localStorage` daje komunikat zamiast pustej strony.

## Kontekst

- Zakres, model danych, przypadki brzegowe: `PLAN.md` (D4, D5, D9, D10, D11).
- Stan wyjściowy: T02 na `main` (PR #5).
- Źródło luk: [review PR #5](https://github.com/KokkerStar/Consol/pull/5#issuecomment-8007400470), „Odstępstwa i ryzyka”.
- „Karta” = karta projektu na tablicy; „okno” = karta przeglądarki z otwartym Consolem.
- Środowisko i zasady jakości: `AGENTS.md`. Skille: `tdd` (domain, storage, app), `frontend-design` i `vercel-react-best-practices` (ui), `web-design-guidelines` przed PR.

## Kroki

Kolejność warstw, każda w cyklu TDD (testy czerwone → zielone). Treść testów i wskazówki: [`T03-add-remove-project.plan.md`](T03-add-remove-project.plan.md).

1. **Domena:** `createProject.ts`.
2. **Storage:** `openStorage`.
3. **App:** zapis na świeżych danych, `addProject`, `removeProject`, `refresh`.
4. **UI:** `AddProjectForm`, `RemoveConfirm`, zmiany w `ProjectCard` i `App`, `main.tsx`.
5. **Checki i PR:** `npm run check` zielone; gałąź `t03-add-remove-project`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

## Kontrakty

### `src/domain/createProject.ts` (nowy)

```ts
export type NameError = 'empty' | 'tooLong';
export type CreateResult = { ok: true; project: Project } | { ok: false; error: NameError };

/** Slug [a-z0-9-] z nazwy; 'projekt', gdy nic nie zostaje. */
export function slugify(name: string): string;

/** Nowy pomysł z samej nazwy. */
export function createProject(
  name: string,
  ctx: { now: number; existingIds: readonly string[] },
): CreateResult;
```

- `slugify`: małe litery; `ł` → `l`; pozostałe znaki diakrytyczne przez `normalize('NFD')` i usunięcie znaków łączących; każdy ciąg innych znaków niż `[a-z0-9]` → jeden `-`; bez `-` na początku i końcu.
- `createProject`: nazwa przycięta (`trim`); pusta → `'empty'`, dłuższa niż `LIMITS.name` → `'tooLong'`.
- `id` = slug; gdy zajęty, pierwszy wolny z `-2`, `-3`, … Dwa projekty o tej samej nazwie są dozwolone.
- Pozostałe pola: `status: 'idea'`, `stage`, `nextStep`, `notes` = `''`, `recentChanges: []`, linki `null`, `updatedAt: now`.

### `src/storage/projectRepository.ts` (dopisz)

```ts
/** Zwraca storage z `get`; gdy `get` rzuci wyjątek, zwraca StorageLike, którego obie metody rzucają. */
export function openStorage(get: () => StorageLike): StorageLike;
```

Dzięki temu zablokowany `localStorage` przechodzi istniejącą ścieżką: `load` → `error` → komunikat w `App`.

### `src/app/projectService.ts` (zmień)

```ts
export type AddResult =
  | { ok: true; project: Project }
  | { ok: false; reason: 'invalid'; error: NameError }
  | { ok: false; reason: 'saveFailed' };

export type RemoveResult = { ok: true } | { ok: false; reason: 'saveFailed' };

// ProjectService — dopisz:
addProject(name: string): AddResult;
removeProject(id: string): RemoveResult;
/** Wczytuje zapis ponownie po zmianie w innym oknie. */
refresh(): void;
```

**Zapis na świeżych danych.** `updateProject`, `addProject` i `removeProject` zaczynają od `repository.load()` i zmieniają listę bazową:

| Wynik `load` | Lista bazowa |
| ------------ | ------------ |
| `ok`, `parseProjects` zwraca listę | lista ze storage |
| `empty` | lista z bieżącego stanu `ready`; w stanie `error` → `saveFailed` |
| `error` albo `parseProjects` → `null` | brak: wynik `saveFailed`, bez `save`, stan bez zmian |

- Sukces: `save` całej nowej listy, nowy obiekt stanu, każdy słuchacz wywołany raz. `save` → `false`: `saveFailed`, stan bez zmian, bez powiadomień.
- `updateProject` w stanie `error` stosuje tę samą tabelę (w T02 zwracał `notFound`); `notFound` oznacza tylko brak `id` na liście bazowej.
- `addProject`: `existingIds` z listy bazowej; nowy projekt na końcu listy.
- `removeProject`: `id` nieobecne na liście bazowej (usunięte w innym oknie) → `{ ok: true }` bez `save`; stan przyjmuje listę bazową, słuchacze powiadomieni.
- `refresh`: `ok` + poprawna lista → stan `ready` z tą listą; `error` lub niepoprawna lista → stan `error`; w obu przypadkach słuchacze powiadomieni raz. `empty` → stan bez zmian, bez powiadomień. `refresh` nigdy nie wywołuje `save`.
- Ta sama karta edytowana w dwóch oknach: wygrywa ostatni zapis pól formularza; wpisy „Ostatnich zmian” z obu okien zostają (D10).

### UI

**`src/main.tsx`**

- Repozytorium: `createProjectRepository(openStorage(() => window.localStorage))`.
- `window.addEventListener('storage', …)` woła `service.refresh()`, gdy `event.key === STORAGE_KEY` albo `event.key === null`.

**`AddProjectForm({ onAdd }: { onAdd: (name: string) => AddResult })`** — zawsze widoczny nad tablicą w stanie `ready`:

- `<form noValidate aria-label="Dodaj projekt">`: pole z widoczną etykietą „Nowy projekt” (`type="text"`, `maxLength={LIMITS.name}`, `autoComplete="off"`) i przycisk „Dodaj” (`type="submit"`).
- `ok`: pole wyczyszczone, fokus w polu.
- `invalid`: komunikat pod polem (`empty` → „Podaj nazwę projektu.”, `tooLong` → „Za długi tekst (maks. 60 znaków).”), `aria-invalid="true"`, `aria-describedby`, fokus w polu, wpisana wartość zostaje.
- `saveFailed`: `<p role="alert">` „Nie udało się dodać projektu. Spróbuj ponownie.”, wartość zostaje.
- Kolejna próba usuwa poprzedni komunikat błędu.

**`RemoveConfirm({ name, onConfirm, onCancel }: { name: string; onConfirm: () => RemoveResult; onCancel: () => void })`** — zastępuje stopkę karty, reszta karty zostaje widoczna:

- `role="group"` nazwane przez `aria-labelledby` tekstem „Usunąć projekt „{name}”? Tej operacji nie można cofnąć.”
- Przyciski „Usuń projekt” i „Anuluj”; po otwarciu fokus na „Anuluj”; `Escape` działa jak „Anuluj”.
- `saveFailed`: `<p role="alert">` „Nie udało się usunąć projektu. Spróbuj ponownie.”, potwierdzenie zostaje otwarte.

**`ProjectCard`** — nowy prop `onRemove: () => RemoveResult`:

- W stopce obok „Edytuj” przycisk „Usuń” z `aria-label="Usuń {name}"`; otwiera `RemoveConfirm`. Anulowanie → stopka wraca, fokus na „Usuń {name}”.
- Id nagłówka „Ostatnie zmiany” zmienia się na `changes-{id}`: dotychczasowe `project-{id}-changes` zderza się z kartą o `id` `{id}-changes`.

**`App`**

- Pod formularzem dodawania stale obecny `<p role="status">`: po dodaniu „Dodano projekt „{name}”.”, po usunięciu „Usunięto projekt „{name}”.”; nieudane dodanie lub usunięcie czyści go do pustego tekstu.
- `<main tabIndex={-1}>`; po udanym usunięciu fokus na `<main>` przez `focus({ preventScroll: true })`.
- Pusta lista: zamiast `<ul>` tekst „Brak projektów. Wpisz nazwę powyżej i wybierz „Dodaj”.”. Po odświeżeniu tablica zostaje pusta (dane startowe wracają tylko przy braku klucza).

**`App.css`**

- Pola (`.edit-form__control`, też pole dodawania): ramka o kontraście ≥ 3:1 do białego (nowa custom property, np. `#64748b`), `font-size: 1rem`.
- „Usuń projekt” wyróżniony kolorem błędu z istniejących custom properties, kontrast tekstu ≥ 4.5:1.

## Pliki

Utwórz:

- `src/domain/createProject.ts`, `src/domain/createProject.test.ts`
- `src/ui/AddProjectForm.tsx`, `src/ui/AddProjectForm.test.tsx`
- `src/ui/RemoveConfirm.tsx`

Zmień:

- `src/storage/projectRepository.ts`, `src/storage/projectRepository.test.ts`
- `src/app/projectService.ts`, `src/app/projectService.test.ts`
- `src/main.tsx`
- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`
- `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`

Pozostałe pliki repo bez zmian (w tym `package.json`, `package-lock.json`, `ProjectEditForm.tsx`).

## Ograniczenia

- Bez nowych zależności.
- Warstwy jak w T02: `domain` bez Reacta, storage i `Date`; `ui` nie importuje `storage` (poza testami); `window.localStorage` i nasłuch `storage` tylko w `main.tsx`.
- Testy komponentów: `// @vitest-environment jsdom`, `afterEach(cleanup)`, `@testing-library/user-event`. Dwa okna symulują dwa serwisy na jednym `createMemoryStorage`.
- Istniejące testy zostają; w `ProjectCard.test.tsx` dochodzi prop `onRemove`.
- Poza zakresem: zmiana nazwy projektu, cofanie usunięcia, filtr i liczniki (T04), import i eksport (T05).

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test `slugify`: `'Kapitał i budżet'` → `'kapital-i-budzet'`; `'  Żółć!! 2.0 '` → `'zolc-2-0'`; `'日本'` → `'projekt'`.
- [ ] Test `createProject`: `'  Nowy pomysł '` przy `now: 1000` → pełny projekt z `id: 'nowy-pomysl'`, `name: 'Nowy pomysł'`, `status: 'idea'`, pustymi polami i `updatedAt: 1000`, a `parseProjects([project])` go przyjmuje; `'Menu'` przy `existingIds: ['menu', 'menu-2']` → `id: 'menu-3'`; `'   '` → `'empty'`; 60 znaków → `ok`, 61 → `'tooLong'`.
- [ ] Test `openStorage`: `get` zwraca storage → ten sam obiekt; `get` rzuca → repozytorium na wyniku daje `load` → `error` i `save` → `false`, a serwis startuje w stanie `error`.
- [ ] Test serwisu, dwa okna: A i B na wspólnej pamięci; A zmienia etap Menu, B (bez `refresh`) zmienia etap Ideas → storage i stan B mają obie zmiany. Tak samo dla `addProject` i `removeProject` w B.
- [ ] Test serwisu, uszkodzenie w trakcie: po starcie `ready` w storage ląduje `'{'` → `updateProject`, `addProject`, `removeProject` zwracają `saveFailed`, surowa wartość pozostaje `'{'`, stan bez zmian, słuchacz niewywołany.
- [ ] Test serwisu, `addProject`: `ok` z projektem na końcu listy w stanie i storage, słuchacz wywołany raz; `''` → `invalid` / `'empty'`; `setItem` rzuca → `saveFailed`, stan bez zmian.
- [ ] Test serwisu, `removeProject`: projekt znika ze stanu i storage; usunięcie ostatniego → `[]`, a nowy serwis na tej pamięci startuje z `[]`; `id` usunięte wcześniej przez okno A → `ok` i stan B bez tego projektu; `setItem` rzuca → `saveFailed`, stan bez zmian.
- [ ] Test serwisu, `refresh`: po zapisie w A stan B równy stanowi A, słuchacz B wywołany raz; uszkodzony zapis → stan `error`, wartość w storage bez zmian; usunięty klucz → ta sama referencja stanu, klucz nadal nieobecny.
- [ ] Test `AddProjectForm` (jsdom): wpisanie nazwy i `Enter` → `onAdd` raz z tą nazwą, pole puste z fokusem; `empty` → „Podaj nazwę projektu.”, `aria-invalid="true"`, fokus w polu; `saveFailed` → alert i zachowana wartość.
- [ ] Test `ProjectCard` (jsdom): „Usuń Menu” → grupa z pytaniem i fokusem na „Anuluj”, `onRemove` niewywołany; „Anuluj” i `Escape` → fokus na „Usuń Menu”, `onRemove` niewywołany; „Usuń projekt” → `onRemove` raz; `saveFailed` → alert „Nie udało się usunąć projektu. Spróbuj ponownie.”.
- [ ] Test `App` (jsdom): dodanie „Nowy pomysł” → karta z plakietką „pomysł” między Menu a Ideas, status „Dodano projekt „Nowy pomysł”.”, karta zostaje po symulacji odświeżenia; usunięcie Menu → brak karty, status „Usunięto projekt „Menu”.”, fokus na `<main>`; zapis `[]` → tekst „Brak projektów…” i formularz dodawania; otwarty formularz edycji Menu z wpisanym tekstem zachowuje go, gdy inne okno zmieni Ideas i serwis wykona `refresh` (w `act`).
- [ ] `npm run dev` (opis w raporcie): dwa okna obok siebie — dodanie, edycja i usunięcie w jednym widać w drugim bez odświeżania; zablokowane dane witryny w ustawieniach przeglądarki → komunikat błędu zamiast pustej strony; dodanie i usunięcie samą klawiaturą z widocznym fokusem; 360 px bez poziomego przewijania (formularz dodawania, potwierdzenie usunięcia z nazwą 60 znaków bez spacji).
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

## Review Focus

- Każdy zapis startuje od świeżego odczytu, a uszkodzony lub nieczytelny zapis nigdy nie jest nadpisywany.
- `refresh` nie zapisuje niczego i nie gubi tekstu wpisanego w otwartym formularzu.
- Usunięcie wymaga dwóch świadomych kroków; domyślny fokus na „Anuluj”.
- Fokus po dodaniu, anulowaniu i usunięciu; pusta tablica nie wraca do danych startowych.
- Unikalność `id` w danych i w DOM.
