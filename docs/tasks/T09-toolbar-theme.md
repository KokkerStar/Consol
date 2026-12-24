# T09 — Pasek ikon i motyw ciemny

## Status

done · zmergowane w PR #19 (2026-12-24) · zaakceptowane przez Dawida 2026-12-24 · plan: [`T09-toolbar-theme.plan.md`](T09-toolbar-theme.plan.md)

## Cel

Na wierzchu zostają nagłówek, „Nowy projekt” i lista projektów. Filtr, kopia danych i odświeżanie GitHuba chowają się za ikonami obok nagłówka, a trzecia kontrolka przełącza motyw jasny i ciemny.

## Kontekst

- Zakres, warstwy, model danych: `PLAN.md` (D10, D12, D14, D15, D18, D19 oraz nowe D21, D22).
- Stan wyjściowy: T07 na `main` (PR #17).
- Fakty, na których stoi projekt:
  - Import kopii jest jedyną drogą wyjścia z uszkodzonego zapisu (D14), więc ustawienia muszą działać także w stanie błędu.
  - Testy `App` zakładają jeden `role="status"` na stronie i `h2` tylko w nazwach projektów.
  - `BackupPanel` sam obsługuje Escape w podglądzie importu i woła `preventDefault()`.
  - `GithubBar`, znikając z fokusem w środku, oddaje go do `main`. W nagłówku nie ma nad sobą `main`, więc fokus by zginął.
  - `src/pwa.test.ts` wymaga `theme-color` `#f4f6f9` w `index.html` i w manifeście. Manifest nie zna motywów, więc ekran startowy aplikacji zostaje jasny.
- Skille: `tdd` (storage, app, ui), `frontend-design` i `vercel-react-best-practices` (ui), `web-design-guidelines` przed PR.

## Kroki

1. **Motyw, logika:** `themeStore`, `themeService`, skrypt startowy w `index.html`.
2. **Motyw, wygląd:** `applyTheme`, zmienne CSS, test kontrastu, `ThemeToggle`.
3. **Panele:** `IconPanel`, przeniesienie filtra, kopii i GitHuba w `App`.
4. **Checki i PR:** `npm run check` zielone; gałąź `t09-toolbar-theme`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

Treść testów i wskazówki: [`T09-toolbar-theme.plan.md`](T09-toolbar-theme.plan.md).

## Kontrakty

### `src/storage/themeStore.ts` (nowy)

```ts
export const THEME_KEY = 'consol.theme.v1';
export type ThemeStore = {
  /** Nigdy nie rzuca; brak zapisu, obca wartość i błąd odczytu to null. */
  load(): 'light' | 'dark' | null;
  /** false, gdy zapis się nie udał. */
  save(theme: 'light' | 'dark'): boolean;
};
export function createThemeStore(storage: StorageLike): ThemeStore;
```

W `localStorage` leży sam tekst `light` albo `dark`.

### `src/app/themeService.ts` (nowy)

```ts
export type Theme = 'light' | 'dark';
export type SystemTheme = { get(): Theme; subscribe(listener: () => void): () => void };
export type ThemeService = {
  getState(): Theme;
  subscribe(listener: () => void): () => void;
  setTheme(theme: Theme): void;
  /** Po zmianie zapisu w innym oknie. */
  reload(): void;
};
export function createThemeService(deps: { store: ThemeStore; system: SystemTheme }): ThemeService;
```

- Bez zapisanego wyboru obowiązuje motyw systemu i zmienia się razem z nim, także przy otwartej aplikacji.
- `setTheme` zapisuje wybór. Od tej chwili zmiany w systemie są bez znaczenia.
- Nieudany zapis: motyw zmienia się w tym oknie do odświeżenia, bez komunikatu.

### `src/ui/applyTheme.ts` (nowy), `index.html`, `src/main.tsx`

- `applyTheme(theme)` ustawia `data-theme` na `<html>` i `content` w `meta[name="theme-color"]`: `#f4f6f9` albo `#0f172a`, czyli `--color-bg` danego motywu.
- `index.html`: krótki skrypt w `<head>`, bez `type="module"`, przed pierwszym rysowaniem ustawia `data-theme` z `consol.theme.v1`, a gdy nie ma poprawnego wyboru, z `prefers-color-scheme`. Zablokowany `localStorage` liczy się jak brak wyboru. Początkowy `theme-color` w pliku bez zmian.
- `main.tsx` składa `SystemTheme` z `matchMedia('(prefers-color-scheme: dark)')`, woła `applyTheme` na starcie i po każdej zmianie, a zdarzenie `storage` z `THEME_KEY` albo `null` kieruje do `reload()`.

### `src/ui/ThemeToggle.tsx` (nowy)

`ThemeToggle({ theme, onChange }: { theme: Theme; onChange: (theme: Theme) => void })`: `role="group"` „Motyw” z dwoma przyciskami z `aria-pressed`: „Jasny motyw” (słońce) i „Ciemny motyw” (księżyc). Klik w wybrany przycisk też zapisuje wybór.

### `src/ui/IconPanel.tsx` (nowy)

```ts
IconPanel(props: {
  icon: ReactNode;
  /** Nazwa dostępna przycisku. */
  label: string;
  /** Widoczny tytuł i nazwa dostępna panelu. */
  title: string;
  badge?: number;
  /** Wyróżnienie przycisku. */
  active?: boolean;
  /** `close` chowa panel i oddaje fokus ikonie. */
  children: (close: () => void) => ReactNode;
})
```

- Przycisk z `aria-expanded` i `aria-haspopup="dialog"`. Panel to niemodalny `role="dialog"`, obecny w DOM tylko po otwarciu, tuż za swoim przyciskiem. Tytuł nie jest nagłówkiem `h2`.
- Otwarcie przenosi fokus na panel (`tabIndex={-1}`), więc Tab prowadzi do pierwszej kontrolki.

| Zamknięcie | Fokus po zamknięciu |
| ---------- | ------------------- |
| ponowny klik ikony, „Zamknij” (nazwa dostępna „Zamknij: {title}”), Escape bez `defaultPrevented`, `close()` | ikona |
| `pointerdown` poza panelem i ikoną | tam, gdzie kliknięto; klik działa normalnie |
| fokus przechodzi poza panel i ikonę (Tab, `focus()` z kodu) | tam, gdzie przeszedł |

- Dzięki dwóm ostatnim wierszom otwarty jest najwyżej jeden panel.
- `IconPanel` odmontowany z fokusem w środku (np. inne okno usunęło ostatni projekt) oddaje fokus do `main`.
- Utrata fokusu przez okno, np. przy wyborze pliku, zostawia panel otwarty.

### `src/ui/icons.tsx` (nowy)

Ikony SVG w kodzie (słońce, księżyc, filtr, zębatka) z `aria-hidden="true"` i `currentColor`.

### `src/ui/App.tsx`

`App` dostaje nowy, wymagany prop `theme: ThemeService`. Nagłówek od góry: wiersz z tytułem i ikonami, pod nim `role="status"`. Panele otwierają się pod komunikatem, więc wynik eksportu i odświeżania widać przy otwartym panelu.

- **Filtr** (`title` „Filtr statusu”): w środku `StatusFilterBar` bez zmian. Wybór zmienia tablicę i woła `close()`. „Wszystkie” pełni rolę resetu. Plakietka to liczba projektów w wybranym filtrze. `label`: „Filtr: {etykieta}, projekty: {liczba}”. Ikona jest widoczna wtedy, kiedy dziś pasek filtrów.
- **Wybrany filtr inny niż „Wszystkie”:** ikona jest wyróżniona, a nad tablicą stoi wiersz „Filtr: {etykieta}” z przyciskiem „Wyczyść filtr”. Przycisk robi to samo co „Pokaż wszystkie”, z fokusem na `main`. Przy „Wszystkie” wiersza nie ma.
- **Ustawienia** (`label` i `title` „Ustawienia i dane”): `BackupPanel`, a pod nim `GithubBar` na dzisiejszych warunkach. Ikona jest zawsze, także przy uszkodzonym zapisie.
  - Eksport i odświeżanie zostawiają panel otwarty, a fokus na przycisku.
  - Udany import zamyka panel, bo fokus przechodzi na `main` (jak dziś).
- **Komunikat o uszkodzonym zapisie** wskazuje nową drogę: „Możesz odtworzyć tablicę z pliku kopii: otwórz „Ustawienia i dane” i wybierz „Importuj kopię”.” Poprzednie zdania bez zmian.

### `src/ui/GithubBar.tsx`

Znikając z fokusem w środku, przycisk oddaje go najbliższemu `[role="dialog"]` zamiast `main`. Reszta bez zmian.

### `src/ui/App.css`

- Kolory ciemne to jeden blok `:root[data-theme='dark']` z `color-scheme: dark`; jasny ma `color-scheme: light`. Każdy kolor w regułach pochodzi ze zmiennej.
- Nowa zmienna `--color-on-accent` (jasny `#ffffff`) zastępuje biały tekst na `--color-focus` i `--color-error`.
- Panel leży nad treścią, wyrównany do prawej krawędzi nagłówka, szerokość `min(100%, 22rem)`. Ikony i połówki przełącznika mają min. 44 × 44 px. Przy 360 px podtytuł może się zawinąć.

| Zmienna `--color-*` | Ciemny | Zmienna `--color-*` | Ciemny |
| --- | --- | --- | --- |
| `bg` | `#0f172a` | `link-bg` | `#273449` |
| `surface` | `#1e293b` | `link-hover` | `#334155` |
| `border` | `#334155` | `link-text` | `#bfdbfe` |
| `border-strong` | `#475569` | `error` | `#fca5a5` |
| `input-border` | `#94a3b8` | `error-hover` | `#fecaca` |
| `text` | `#f1f5f9` | `error-bg` | `#451a1a` |
| `text-muted` | `#b6c2d2` | `error-border` | `#b91c1c` |
| `focus` | `#93c5fd` | `focus-hover` | `#bfdbfe` |
| `on-accent` | `#0f172a` | | |

| Status | Tło | Tekst |
| --- | --- | --- |
| `active` | `#1e3a8a` | `#dbeafe` |
| `almostDone` | `#78350f` | `#fef3c7` |
| `done` | `#14532d` | `#dcfce7` |
| `idea` | `#334155` | `#e2e8f0` |

Architekt policzył kontrast par tekst/tło w obu motywach: najniższy to 5.91:1 (jasny) i 5.74:1 (ciemny).

## Przypadki brzegowe

| Sytuacja | Zachowanie |
| --- | --- |
| Zablokowany `localStorage` albo obca wartość motywu | motyw systemu, aplikacja działa |
| Drugie okno zmienia motyw | to okno przejmuje go od razu |
| Panel zamknięty w trakcie podglądu importu albo czytania pliku | jak „Anuluj”: nic nie zapisano, plik wybiera się ponownie |
| Escape w podglądzie importu | pierwszy zamyka podgląd, drugi panel |
| Import przy otwartym formularzu edycji | komunikat z D15 w panelu; przejście do formularza zamyka panel, więc plik wybiera się ponownie |
| Odświeżanie GitHuba trwa, a panel zamknięto | wynik pojawia się w komunikacie pod nagłówkiem |
| Panel filtra otwarty, inne okno usuwa ostatni projekt albo psuje zapis | ikona i panel znikają, fokus na `main` |
| Projekt dodany przy filtrze, który go ukrywa | jak w D12: filtr wraca na „Wszystkie”, wiersz filtra znika |

## Pliki

Utwórz:

- `src/storage/themeStore.ts`, `src/storage/themeStore.test.ts`
- `src/app/themeService.ts`, `src/app/themeService.test.ts`
- `src/ui/applyTheme.ts`, `src/ui/applyTheme.test.ts`
- `src/ui/ThemeToggle.tsx`, `src/ui/ThemeToggle.test.tsx`
- `src/ui/IconPanel.tsx`, `src/ui/IconPanel.test.tsx`
- `src/ui/icons.tsx`
- `src/theme.test.ts` (skrypt z `index.html` i kontrast z `App.css`)

Zmień:

- `index.html`, `src/main.tsx`
- `vite.config.ts` (tylko `test.css`, żeby test kontrastu dostał treść `App.css`)
- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`
- `src/ui/GithubBar.tsx`

Pozostałe pliki repo bez zmian (w tym `StatusFilterBar`, `BackupPanel`, `ProjectCard`, `public/`, `src/pwa.test.ts`, `package.json`).

## Wpływ na testy

Bez zmian przechodzą testy domeny, storage, `app/`, `github/`, service workera, PWA i wszystkich komponentów poza `App`. W `App.test.tsx` dozwolone są tylko te zmiany:

- Każdy `render(<App …>)` dostaje prop `theme`.
- Test, który używa filtra, kopii albo odświeżania, najpierw otwiera właściwy panel. Wybrany filtr i liczniki sprawdza po otwarciu panelu albo w nazwie ikony.
- Nowe oczekiwania w trzech miejscach: fokus po wyborze filtra jest na ikonie; w „does not import while an edit form is open” plik wybiera się drugi raz; w „moves focus to main when another window…” fokus przechodzi na panel ustawień (nazwa testu mówi wtedy „to the panel”).

## Ograniczenia

- Bez nowych zależności i bez zmian w modelu `Project`. Motyw nie wchodzi do kopii JSON.
- `src/ui/` nie importuje `src/storage/` (poza testami); motyw dostaje przez `ThemeService`.
- Zawartość kart zostaje bez zmian.
- Poza zakresem: trzecia opcja motywu „jak w systemie”, zapamiętywanie filtra, zwijanie sekcji karty, kolejne ustawienia.

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test `themeStore` i `themeService`: zapis i odczyt; obca wartość, rzucający odczyt i zapis; bez wyboru motyw idzie za systemem na żywo; po wyborze już nie; `reload` przejmuje wybór z innego okna.
- [ ] Test skryptu z `index.html`: zapisany `dark` i `light` wygrywa z systemem; brak zapisu i obca wartość → system; rzucający `localStorage` → system.
- [ ] Test kontrastu na wartościach z `App.css`, oba motywy: tekst ≥ 4.5:1, fokus i ramka pola ≥ 3:1. Kolory z `applyTheme` równe `--color-bg`.
- [ ] Test `IconPanel`: każdy wiersz tabeli zamykania z fokusem; Escape z `defaultPrevented` zostawia panel; odmontowanie z fokusem w środku → `main`.
- [ ] Test `App`: na starcie nie ma w DOM przycisków filtra, kopii i odświeżania; po otwarciu działają jak dotąd; otwarcie jednego panelu zamyka drugi; wiersz „Filtr: …” z „Wyczyść filtr”; przy uszkodzonym zapisie import przez ustawienia odtwarza tablicę; zmiana motywu nie zmienia `consol.projects.v1`.
- [ ] `git grep "storage/" -- src/ui ":!*.test.*"` → brak wyników.
- [ ] `npm run build` i `npm run preview` w Chromium (opis w raporcie), 360 i 1280 px, oba motywy: brak poziomego przewijania z zamkniętymi i otwartymi panelami oraz z podglądem importu; całość klawiaturą z widocznym fokusem; ciemny wybór przy jasnym systemie nie błyska jasnym tłem po odświeżeniu.
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

## Review Focus

- Import z podglądem i potwierdzeniem jest osiągalny przy uszkodzonym zapisie.
- Fokus nie ginie po zamknięciu, po imporcie i gdy panel znika przez inne okno.
- Włączony filtr widać bez otwierania panelu, tekstem, nie samym kolorem.
- Klik, który zamyka panel, nadal działa na kliknięty element.
- Skrypt w `index.html` i `themeService` dają ten sam motyw dla tych samych danych.
