# T05 — Eksport i import kopii JSON

## Status

done · zmergowane w PR #11 (2026-12-23) · zaakceptowane przez Dawida 2026-12-23 · plan: [`T05-json-backup.plan.md`](T05-json-backup.plan.md)

## Cel

Jednym kliknięciem pobieram plik z kopią wszystkich projektów, a z takiego pliku odtwarzam tablicę: po podglądzie i potwierdzeniu, w całości albo wcale. Przy okazji zamykamy dwie luki z review T04: formularz usuniętego projektu nie zamyka się od podwójnego „Zapisz” i nie gubi fokusu.

## Kontekst

- Zakres, `ConsolBackup`, przypadki brzegowe: `PLAN.md` (D9, D10, D13–D15).
- Stan wyjściowy: T04 na `main` (PR #9).
- Źródło luk: [review PR #9](https://github.com/KokkerStar/Consol/pull/9), „Odstępstwa i ryzyka”, punkty 1 i 2. Obowiązuje rozwiązanie z tej specyfikacji: osobne `key` zaproponowane w review nie zatrzymują dwukliku przy 1280 px (sprawdzone w Chromium), a stałe przyciski zamykają obie luki.
- „Okno” = karta przeglądarki z otwartym Consolem.
- Skille: `tdd` (domain, app), `frontend-design` i `vercel-react-best-practices` (ui), `web-design-guidelines` przed PR.

## Kroki

1. **UI, luki z T04:** `ProjectEditForm`.
2. **Domena:** `backup.ts`.
3. **App:** `exportBackup`, `importBackup`.
4. **UI, kopia:** `downloadTextFile`, `BackupPanel`, podłączenie w `App`, style.
5. **Checki i PR:** `npm run check` zielone; gałąź `t05-json-backup`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

Treść testów i wskazówki: [`T05-json-backup.plan.md`](T05-json-backup.plan.md).

## Kontrakty

### `src/domain/backup.ts` (nowy)

```ts
export type ConsolBackup = {
  format: 'consol-backup';
  version: 1;
  exportedAt: number;
  projects: Project[];
};

export type BackupError = 'notBackup' | 'newerVersion' | 'invalidData';
export type ParseBackupResult =
  | { ok: true; backup: ConsolBackup }
  | { ok: false; error: BackupError };

/** Treść pliku: JSON z wcięciem 2 spacji. */
export function serializeBackup(projects: readonly Project[], exportedAt: number): string;

/** 'consol-kopia-YYYY-MM-DD.json' */
export function backupFileName(today: string): string;

export function parseBackup(text: string): ParseBackupResult;
```

`parseBackup` sprawdza w tej kolejności, pierwszy błąd wygrywa:

| Warunek | Wynik |
| ------- | ----- |
| niepoprawny JSON, nie obiekt, inny `format`, `version` niebędące liczbą całkowitą ≥ 1 | `notBackup` |
| `version` > 1 | `newerVersion` |
| `exportedAt` niebędące liczbą z zakresu `Date` (±8.64e15) albo `parseProjects(projects)` → `null` | `invalidData` |

Pusta lista projektów jest poprawną kopią. Nieznane klucze są pomijane.

### `src/app/projectService.ts` (dopisz)

```ts
export type ExportResult =
  | { ok: true; fileName: string; text: string }
  | { ok: false; reason: 'readFailed' };
export type ImportResult = { ok: true } | { ok: false; reason: 'saveFailed' };

// ProjectService — dopisz:
exportBackup(): ExportResult;
/** Zastępuje całą listę projektami ze sprawdzonej kopii. */
importBackup(projects: readonly Project[]): ImportResult;
```

- `exportBackup` bierze listę bazową jak zapisy z T03 (świeży odczyt); brak listy bazowej → `readFailed`. Czas i data z `now()` i `today()`. Nie zapisuje, nie zmienia stanu, nie powiadamia.
- `importBackup` zapisuje podaną listę bez wcześniejszego odczytu, bo zastępuje całość (świadomy wyjątek od D10). Działa też w stanie `error`. Sukces: stan `ready` z tą listą, każdy słuchacz wywołany raz. `save` → `false`: `saveFailed`, stan i storage bez zmian, bez powiadomień.

### UI

**`ProjectEditForm`** — zmiana kontraktu `removed` z T04. Oba przyciski to te same elementy DOM przed usunięciem i po nim:

- „Zapisz” zostaje widoczny z `aria-disabled="true"` (bez natywnego `disabled`, które odbiera obsługę klawiatury) i wyglądem nieaktywnego przycisku; wysłanie formularza nadal nie woła `onSave`.
- „Anuluj” zmienia sam tekst na „Zamknij”.
- Komunikat pozostaje nad przyciskami, a fokus tam, gdzie był.

**`src/ui/downloadTextFile.ts`** — `downloadTextFile(fileName: string, text: string): void`: `Blob` typu `application/json`, tymczasowy `<a download>`, adres `blob:` zwolniony po kliknięciu.

**`BackupPanel`**

```ts
{
  boardCount: number | null; // null = stan error
  editing: boolean;          // w tym oknie jest otwarty formularz edycji
  onExport: () => ExportResult;
  onImport: (projects: readonly Project[]) => ImportResult;
}
```

- `<section aria-label="Kopia danych">` z przyciskami „Eksportuj kopię” (tylko gdy `boardCount !== null`) i „Importuj kopię”.
- „Importuj kopię” otwiera wybór pliku przez ukryty `<input type="file" accept=".json,application/json" aria-label="Plik kopii">`. Po wyborze wartość pola jest czyszczona, żeby ten sam plik dało się wybrać ponownie. Gdy wybrano kolejny plik przed odczytaniem poprzedniego, liczy się ostatni.
- Poprawny plik → podgląd: `role="group"` nazwane tekstem poniżej, przyciski „Zastąp projekty” i „Anuluj”, fokus na „Anuluj”. `Escape` działa jak „Anuluj”; po anulowaniu fokus na „Importuj kopię”. Sam wybór pliku niczego nie zapisuje.
  - tablica: „Kopia z {YYYY-MM-DD}, liczba projektów: {n}. Import zastąpi wszystkie projekty na tablicy (teraz: {boardCount}). Tej operacji nie można cofnąć.”
  - stan `error`: „Kopia z {YYYY-MM-DD}, liczba projektów: {n}. Import zastąpi nieczytelny zapis w tej przeglądarce. Tej operacji nie można cofnąć.”
- „Eksportuj kopię” działa także przy otwartym podglądzie, więc obecną tablicę można zachować przed zastąpieniem.
- Komunikaty błędów w `<p role="alert">`; kolejna próba usuwa poprzedni:

| Sytuacja | Tekst |
| -------- | ----- |
| `notBackup` | „To nie jest plik kopii Consola.” |
| `newerVersion` | „Ta kopia pochodzi z nowszej wersji Consola. Odśwież stronę i spróbuj ponownie.” |
| `invalidData` | „Kopia jest uszkodzona. Nic nie zaimportowano.” |
| odczyt pliku rzuca wyjątek | „Nie udało się odczytać pliku. Spróbuj ponownie.” |
| `readFailed` | „Nie udało się utworzyć kopii, bo zapis w przeglądarce jest nieczytelny.” |
| `saveFailed` (podgląd zostaje) | „Nie udało się zapisać kopii w przeglądarce. Spróbuj ponownie.” |
| „Zastąp projekty” przy `editing` (podgląd zostaje, `onImport` niewywołany) | „Najpierw zapisz albo zamknij otwarte formularze edycji.” |

**`App`**

- Kolejność w `<main>`: formularz dodawania (w stanie `error` komunikat błędu), `BackupPanel`, `<p role="status">`, tablica (tylko `ready`). `BackupPanel` i `role="status"` są zamontowane w obu stanach, więc otwarty podgląd przetrwa ich zmianę.
- Komunikat stanu `error` dostaje na końcu zdanie „Możesz odtworzyć tablicę z pliku kopii.”; `role="status"` jest wtedy pusty.
- `editing` = są szkice.
- Udany eksport: `downloadTextFile`, status „Przygotowano plik „{fileName}”.”, fokus zostaje na przycisku.
- Udany import: podgląd zamknięty, filtr `'all'`, status „Zaimportowano kopię. Liczba projektów: {n}.”, fokus na `<main>` przez `focus({ preventScroll: true })`.
- Nieudany eksport lub import czyści status.

**`App.css`** — panel w jednym wierszu z zawijaniem, spokojniejszy wizualnie niż dodawanie projektu; przyciski z istniejących klas `.btn`; styl `.btn[aria-disabled='true']` z kontrastem tekstu ≥ 4.5:1 i widocznym fokusem.

## Pliki

Utwórz:

- `src/domain/backup.ts`, `src/domain/backup.test.ts`
- `src/ui/BackupPanel.tsx`, `src/ui/BackupPanel.test.tsx`
- `src/ui/downloadTextFile.ts`

Zmień:

- `src/app/projectService.ts`, `src/app/projectService.test.ts`
- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`
- `src/ui/ProjectEditForm.tsx`, `src/ui/ProjectEditForm.test.tsx`

Pozostałe pliki repo bez zmian (w tym `src/storage/`, `src/main.tsx`, `package.json`).

## Ograniczenia

- Bez nowych zależności i bez zmian w modelu `Project`; walidacja projektów wyłącznie przez istniejące `parseProjects`.
- Istniejące testy zostają. Jedyny wyjątek: w `ProjectEditForm.test.tsx` asercja o braku „Zapisz” po usunięciu zmienia się na `aria-disabled="true"`.
- Testy komponentów: `// @vitest-environment jsdom`, `afterEach(cleanup)`, `@testing-library/user-event`; w testach `App` moduł `downloadTextFile` jest zastąpiony przez `vi.mock`.
- Poza zakresem: łączenie kopii z tablicą, wybór pojedynczych projektów, cofanie importu, automatyczne kopie, przeciąganie pliku na stronę.

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test `backup`, obieg: `parseBackup(serializeBackup(seedProjects, 1000))` → `ok` z `exportedAt: 1000` i projektami równymi `seedProjects`; to samo dla `[]`; `backupFileName('2026-12-23')` → `'consol-kopia-2026-12-23.json'`.
- [ ] Test `backup`, błędy: `'{'`, `'[]'`, `'null'`, zawartość klucza `localStorage` (`{ version: 1, projects }`), `version: 0` i `version: '1'` → `notBackup`; `version: 2` z nieznaną zawartością → `newerVersion`; `exportedAt: 'x'`, `exportedAt: 9e15`, brak `projects`, jeden projekt z linkiem `http:` i powtórzone `id` → `invalidData`.
- [ ] Test serwisu, `exportBackup`: zmiana zapisana w oknie A jest w kopii z okna B bez `refresh`; uszkodzony zapis → `readFailed`; w obu przypadkach storage i referencja stanu bez zmian, słuchacz niewywołany.
- [ ] Test serwisu, `importBackup`: lista zastąpiona w stanie i storage, słuchacz wywołany raz, nowy serwis na tej pamięci startuje z tą listą; start z `'{'` w storage → po imporcie stan `ready`; `setItem` rzuca → `saveFailed`, stan i storage bez zmian; po `refresh` okno B ma tę samą listę.
- [ ] Test `BackupPanel` (jsdom): poprawny plik → podgląd z datą i obiema liczbami, fokus na „Anuluj”, `onImport` niewywołany; „Anuluj” i `Escape` → fokus na „Importuj kopię”; „Zastąp projekty” → `onImport` raz z projektami z pliku; każdy wiersz tabeli błędów → jego tekst; ten sam plik wybrany drugi raz → znów podgląd; `boardCount: null` → brak „Eksportuj kopię” i tekst o nieczytelnym zapisie.
- [ ] Test `App`, eksport: klik → `downloadTextFile` raz z nazwą z datą i treścią, którą `parseBackup` przyjmuje; status „Przygotowano plik…”.
- [ ] Test `App`, import przy filtrze „Aktywne”: po potwierdzeniu karty z kopii, filtr „Wszystkie”, status „Zaimportowano kopię. Liczba projektów: {n}.”, fokus na `<main>`, a tablica zostaje po ponownym zamontowaniu.
- [ ] Test `App`, import przy otwartym formularzu Menu: komunikat „Najpierw zapisz albo zamknij…”, wpisany tekst i storage bez zmian; po „Anuluj” w formularzu „Zastąp projekty” działa.
- [ ] Test `App`, uszkodzony zapis: sam wybór pliku i „Anuluj” zostawiają surową wartość `'{'`; po „Zastąp projekty” tablica z kopii zamiast komunikatu błędu.
- [ ] Test `App`, podwójne „Zapisz”: tekst w edycji Menu, drugi serwis usuwa Menu, bez `refresh` dwa razy `Enter` na „Zapisz” → formularz i tekst zostają, fokus nadal na „Zapisz” z `aria-disabled="true"`, Menu nie wraca do storage.
- [ ] Test `App`, fokus na „Anuluj”: drugi serwis usuwa Menu, `refresh` → fokus na tym samym przycisku z tekstem „Zamknij”; `Escape` → brak karty, fokus na `<main>`.
- [ ] `npm run dev` (opis w raporcie): eksport, usunięcie projektu i import tego pliku przywraca tablicę, także w drugim oknie bez odświeżania; projekt usunięty w `localStorage` z konsoli tego samego okna, potem dwuklik myszą na „Zapisz” przy 1280 px → formularz zostaje; całość samą klawiaturą z widocznym fokusem; 360 px bez poziomego przewijania z otwartym podglądem.
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

## Review Focus

- Do storage trafia wyłącznie kopia, która przeszła całą walidację i którą użytkownik potwierdził; nieudany import zostawia dane bez zmian.
- Uszkodzony zapis nadpisuje tylko potwierdzony import; pozostałe ścieżki nadal go nie ruszają.
- Import nie kasuje tekstu z otwartego formularza w tym oknie.
- Przyciski formularza to te same elementy DOM przed zmianą `removed` i po niej.
- Fokus po anulowaniu, błędzie i imporcie nie spada na `<body>`.
