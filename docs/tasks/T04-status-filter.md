# T04 — Filtr statusu i liczniki

## Status

done · zmergowane w PR #9 (2026-12-23) · zaakceptowane przez Dawida 2026-12-23 · plan: [`T04-status-filter.plan.md`](T04-status-filter.plan.md)

## Cel

Jednym kliknięciem widzę tylko projekty o wybranym statusie, a liczniki w nagłówku od razu mówią, ile ich jest. Otwarty formularz edycji nigdy nie znika sam: ani po zmianie filtra, ani gdy projekt zostanie usunięty w innym oknie.

## Kontekst

- Zakres, model danych, przypadki brzegowe: `PLAN.md` (D9–D13).
- Stan wyjściowy: T03 na `main` (PR #7).
- Źródło luki z usuniętym projektem: [review PR #7](https://github.com/KokkerStar/Consol/pull/7#issuecomment-8008649506), „Odstępstwa i ryzyka”, punkt 1.
- „Karta” = karta projektu na tablicy; „okno” = karta przeglądarki z otwartym Consolem.
- „Szkic” = projekt z otwartym formularzem edycji w tym oknie, zapamiętany w chwili otwarcia formularza.
- Skille: `tdd` (domain), `frontend-design` i `vercel-react-best-practices` (ui), `web-design-guidelines` przed PR.

## Kroki

1. **Domena:** `statusFilter.ts`.
2. **UI, filtr:** `StatusFilterBar`, podłączenie w `App`, pusty filtr, style.
3. **UI, szkice:** `ProjectEditForm`, `ProjectCard`, `App`.
4. **Checki i PR:** `npm run check` zielone; gałąź `t04-status-filter`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

Treść testów i wskazówki: [`T04-status-filter.plan.md`](T04-status-filter.plan.md).

## Kontrakty

### `src/domain/statusFilter.ts` (nowy)

```ts
export type StatusFilter = 'all' | ProjectStatus;

/** 'all', potem statusy w kolejności STATUS_ORDER. */
export const FILTER_ORDER: readonly StatusFilter[];

/** Wszystkie | Aktywne | Prawie gotowe | Pomysły | Zakończone */
export const FILTER_LABELS: Record<StatusFilter, string>;

export function matchesFilter(status: ProjectStatus, filter: StatusFilter): boolean;

/** Liczba projektów na każdy filtr; 'all' = wszystkie. */
export function countByFilter(projects: readonly Project[]): Record<StatusFilter, number>;

/** Karty do pokazania, w kolejności z sortProjects. */
export function boardProjects(
  projects: readonly Project[],
  filter: StatusFilter,
  drafts: readonly Project[],
): Project[];
```

`boardProjects` zwraca projekty pasujące do filtra oraz wszystkie szkice, każde `id` raz. Gdy `id` szkicu jest w `projects`, wynik zawiera wersję z `projects`; gdy go nie ma (usunięty w innym oknie), wersję ze `drafts`. Dane wejściowe zostają bez zmian.

### UI

**`StatusFilterBar({ counts, value, onChange }: { counts: Record<StatusFilter, number>; value: StatusFilter; onChange: (filter: StatusFilter) => void })`**

- `role="group"` z `aria-label="Filtr statusu"`; pięć `<button type="button">` w kolejności `FILTER_ORDER`.
- Nazwa dostępna = etykieta, spacja, licznik, np. „Aktywne 2”. Wybrany przycisk ma `aria-pressed="true"`, pozostałe `"false"`.
- Filtr z licznikiem 0 pozostaje klikalny.

**`ProjectEditForm`** — nowy prop `removed: boolean`. Gdy `true`:

- wpisane wartości i fokus zostają; pola pozostają edytowalne, żeby dało się skopiować tekst;
- `<p role="alert">` „Ten projekt usunięto w innym oknie. Zmian nie da się zapisać. Skopiuj potrzebny tekst, zanim zamkniesz formularz.”; komunikat o nieudanym zapisie jest ukryty;
- brak przycisku „Zapisz”, zamiast „Anuluj” przycisk „Zamknij” (woła `onDone`); wysłanie formularza nie woła `onSave`.

Wynik `notFound` z `onSave` nie pokazuje „Nie udało się zapisać zmian…”: `App` odświeża stan i formularz dostaje `removed`.

**`ProjectCard`** — nowe propy `removed: boolean` (przekazany do formularza) i `onEditingChange: (editing: boolean) => void`: `true` po kliknięciu „Edytuj”, `false` po zamknięciu formularza (zapis, „Anuluj”, „Zamknij”, `Escape`). Wywołanie w obsłudze zdarzenia, nie w efekcie.

**`App`** — stan lokalny: filtr (start `'all'`) i szkice po `id`.

- `StatusFilterBar` w `<header>`, gdy stan jest `ready` i lista projektów niepusta. Liczniki liczą projekty ze stanu serwisu, bez usuniętych szkiców.
- Tablica pokazuje `boardProjects(…)`; `removed` = `id` nieobecne w stanie serwisu.
- Komunikaty zamiast tablicy tylko wtedy, gdy `boardProjects` jest puste:
  - brak projektów → dotychczasowy tekst „Brak projektów…”;
  - są projekty, żaden nie pasuje → „Brak projektów w filtrze „{etykieta}”.” i przycisk „Pokaż wszystkie” (filtr `'all'`, fokus na `<main>`).
- Stan `error` czyści szkice.

| Zdarzenie | Filtr | `role="status"` | Fokus |
| --------- | ----- | --------------- | ----- |
| Zmiana filtra | wybrany | pusty | na klikniętym przycisku |
| Dodanie, filtr `'all'` albo `'idea'` | bez zmian | „Dodano projekt „{name}”.” | pole nazwy |
| Dodanie, inny filtr | wraca na `'all'` | „Dodano projekt „{name}”.” | pole nazwy |
| Zapis, karta nadal pasuje | bez zmian | pusty | „Edytuj {name}” |
| Zapis, nowy status poza filtrem | bez zmian, karta znika | „Zapisano „{name}”. Karta jest poza filtrem „{etykieta}”.” | `<main>` |
| `updateProject` → `notFound` | bez zmian | pusty | bez zmian; `service.refresh()` |
| Zamknięcie bez zapisu, karta nie pasuje do filtra albo jest usunięta | bez zmian, karta znika | pusty | `<main>` |

Fokus na `<main>` jak w T03: `focus({ preventScroll: true })`.

**`App.css`**

- Przyciski filtra: min. 44 px wysokości, zawijanie wierszy, widoczny fokus jak w `.btn`, kontrast tekstu ≥ 4.5:1.
- Wybrany filtr odróżnia się wypełnieniem, a nie samym odcieniem tekstu; nowe przejścia są objęte istniejącym `prefers-reduced-motion`.

## Pliki

Utwórz:

- `src/domain/statusFilter.ts`, `src/domain/statusFilter.test.ts`
- `src/ui/StatusFilterBar.tsx`, `src/ui/StatusFilterBar.test.tsx`

Zmień:

- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`
- `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`
- `src/ui/ProjectEditForm.tsx`, `src/ui/ProjectEditForm.test.tsx`

Pozostałe pliki repo bez zmian (w tym `src/app/`, `src/storage/`, `package.json`).

## Ograniczenia

- Bez nowych zależności i bez zmian w modelu danych; filtr nie trafia do `localStorage` ani do adresu.
- Istniejące testy zostają; w testach `ProjectCard` i `ProjectEditForm` dochodzą tylko nowe propy.
- Testy komponentów: `// @vitest-environment jsdom`, `afterEach(cleanup)`, `@testing-library/user-event`. Drugie okno symuluje drugi serwis na tym samym `createMemoryStorage`, a zdarzenie `storage` — `act(() => service.refresh())`.
- Poza zakresem: wyszukiwanie po nazwie, wybór kilku statusów naraz, przywracanie usuniętego projektu, ochrona formularza przy uszkodzonym zapisie (stan `error`), import i eksport (T05).

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test `countByFilter`: dane startowe → `{ all: 5, active: 2, almostDone: 1, idea: 0, done: 2 }`; `[]` → same zera.
- [ ] Test `boardProjects` na danych startowych: `'all'` bez szkiców = `sortProjects`; `'active'` → `['consol', 'capital']`; `'active'` ze szkicem Menu → Menu też na liście, raz; szkic o `id` spoza `projects` → na liście w wersji ze szkicu; szkic ze starszą wersją istniejącego projektu → wersja z `projects`.
- [ ] Test `StatusFilterBar` (jsdom): pięć przycisków w kolejności „Wszystkie 5”, „Aktywne 2”, „Prawie gotowe 1”, „Pomysły 0”, „Zakończone 2”; dokładnie jeden z `aria-pressed="true"`; klik „Pomysły 0” → `onChange('idea')` raz.
- [ ] Test `ProjectEditForm` (jsdom): przejście `removed` z `false` na `true` po wpisaniu tekstu → tekst i fokus w polu zostają, alert „Ten projekt usunięto w innym oknie…”, brak „Zapisz”; wysłanie formularza → `onSave` niewywołany; „Zamknij” i `Escape` → `onDone` raz.
- [ ] Test `ProjectCard` (jsdom): „Edytuj Menu” → `onEditingChange(true)`; „Anuluj” → `onEditingChange(false)`.
- [ ] Test `App`, filtr (jsdom): „Aktywne 2” → tylko „Consol” i „Kapitał i budżet”; „Pomysły 0” → „Brak projektów w filtrze „Pomysły”.”, a „Pokaż wszystkie” → pięć kart i fokus na `<main>`; ponowne zamontowanie → filtr „Wszystkie”; pusta tablica i stan `error` → brak grupy „Filtr statusu”.
- [ ] Test `App`, dodawanie przy filtrze: „Aktywne” + nowy projekt → filtr „Wszystkie”, licznik „Pomysły 1”, nowa karta widoczna; to samo przy „Pomysły” → filtr bez zmian.
- [ ] Test `App`, zapis przy filtrze: „Prawie gotowe”, status Menu zmieniony na „zakończony” → karta znika, status „Zapisano „Menu”. Karta jest poza filtrem „Prawie gotowe”.”, fokus na `<main>`, liczniki „Prawie gotowe 0” i „Zakończone 3”.
- [ ] Test `App`, szkic a filtr: wpisany tekst w edycji Menu, klik „Aktywne 2” → formularz i tekst zostają; „Anuluj” → karta Menu znika, fokus na `<main>`. Zmiana statusu Menu w innym oknie przy filtrze „Prawie gotowe” też zostawia formularz i tekst.
- [ ] Test `App`, usunięcie w innym oknie: wpisany tekst w edycji Menu, drugi serwis usuwa Menu, `refresh` → tekst i fokus zostają, alert widoczny, licznik „Wszystkie 4”; „Zamknij” → brak karty, fokus na `<main>`. Ten sam wynik bez `refresh`, po kliknięciu „Zapisz” (ścieżka `notFound`), a Menu nie wraca do storage. Tak samo dla jedynego projektu na tablicy: formularz widoczny zamiast „Brak projektów…”.
- [ ] `npm run dev` (opis w raporcie): filtr samą klawiaturą z widocznym fokusem; 360 px bez poziomego przewijania z paskiem filtra i licznikami dwucyfrowymi; dwa okna — usunięcie projektu edytowanego w drugim pokazuje komunikat, a tekst da się skopiować.
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

## Review Focus

- Żadna ścieżka poza stanem `error` nie odmontowuje otwartego formularza bez decyzji użytkownika.
- Usunięty projekt nie wraca do storage przez zapis z otwartego formularza.
- Fokus nigdy nie spada na `<body>`, gdy karta znika po działaniu w tym oknie.
- Liczniki zgadzają się ze stanem serwisu po dodaniu, edycji, usunięciu i `refresh`.
- Logika filtra jest w `domain`; `App` tylko ją składa.
