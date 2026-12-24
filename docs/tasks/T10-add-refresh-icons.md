# T10 — Ikony „Dodaj” i „Odśwież”

## Status

done · PR #21, test na telefonie potwierdzony przez Dawida 2026-12-24 · plan: [`T10-add-refresh-icons.plan.md`](T10-add-refresh-icons.plan.md)

## Cel

Przycisk „Dodaj” staje się ikoną plus, a odświeżanie danych z GitHuba wychodzi z panelu ustawień na główny ekran jako ikona w nagłówku.

## Kontekst

- Zakres, warstwy, model danych: `PLAN.md` (D11, D12, D16, D21 oraz nowe D23).
- Stan wyjściowy: T09 na `main` (PR #19).
- Fakty, na których stoi projekt:
  - Cztery kontrolki nagłówka zajmują 244 px. Przy 360 px zostaje 328 px, więc obok tytułu się nie mieszczą.
  - Nagłówek jest poza `main`. `GithubBar` oddaje dziś fokus do `role="dialog"`, którego nad ikoną już nie będzie.
  - Fokus ginie, gdy stoi na „Wyczyść filtr” albo „Pokaż wszystkie”, a przycisk znika przez inne okno (ryzyko 2 z review PR #19). To samo dotyczy formularza „Nowy projekt”.
  - `.btn` stoi w `App.css` po `.add-form__submit` i nadpisuje jego `padding`; ikona plus ściska się wtedy do kilku pikseli.
- Skille: `tdd`, `frontend-design` i `vercel-react-best-practices`, `web-design-guidelines` przed PR.

## Kroki

1. **Klocki:** `useReturnFocusToMain`, `GithubRefreshButton`, `GithubLimit`, ikony.
2. **Ekran:** nagłówek i wiersz filtra w `App`, plus w `AddProjectForm`, style.
3. **Checki i PR:** `npm run check` zielone; gałąź `t10-add-refresh-icons`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

Treść testów i wskazówki: [`T10-add-refresh-icons.plan.md`](T10-add-refresh-icons.plan.md).

## Kontrakty

### `src/ui/useReturnFocusToMain.ts` (nowy)

```ts
/** Element znikający z DOM z fokusem w środku oddaje go do `main`. */
export function useReturnFocusToMain(ref: RefObject<HTMLElement | null>): void;
```

Przejmuje istniejący `useLayoutEffect` z `IconPanel`. Używają go: `IconPanel`, `GithubRefreshButton`, `ShowAllButton`, `AddProjectForm`.

### `src/ui/GithubRefreshButton.tsx` (nowy)

`GithubRefreshButton({ loading, onRefresh }: { loading: boolean; onRefresh: () => void })`: przycisk `icon-button` z ikoną odświeżania.

| Stan | Nazwa dostępna | Zachowanie |
| --- | --- | --- |
| gotowy | „Odśwież dane z GitHuba” | klik woła `onRefresh` |
| `loading` | „Pobieram dane…” | `aria-disabled="true"`, klik nic nie robi, fokus zostaje, ikona przygaszona i obraca się |

Przy `prefers-reduced-motion: reduce` ikona się nie obraca, tylko jest przygaszona.

### `src/ui/GithubLimit.tsx` (zastępuje `GithubBar.tsx`)

`GithubLimit({ blockedUntil }: { blockedUntil: number | null })`: sam akapit o limicie z dzisiejszym tekstem i licznikiem czasu, a poza limitem `null`.

### `src/ui/ShowAllButton.tsx` (nowy)

`ShowAllButton({ label, onClick }: { label: string; onClick: () => void })`: dzisiejszy przycisk `btn btn--secondary` dla „Wyczyść filtr” i „Pokaż wszystkie”.

### `src/ui/App.tsx`

- Kolejność w nagłówku: motyw, odświeżanie, filtr, ustawienia. Stałe klucze, żeby otwarty panel przetrwał zniknięcie sąsiedniej ikony.
- Ikona odświeżania i `GithubLimit` są wtedy, kiedy dziś `GithubBar`: gdy tablica ma choć jedno repo na GitHubie. Przy uszkodzonym zapisie ich nie ma.
- `GithubLimit` stoi w nagłówku pod `role="status"`, więc panele otwierają się pod nim.
- Kliknięcie odświeżania od razu ustawia komunikat „Pobieram dane z GitHuba…”, a po zakończeniu dzisiejszy komunikat wyniku. Automatyczne pobieranie przy otwarciu nadal nie pisze nic; widać je tylko na ikonie.
- Panel „Ustawienia i dane” zawiera tylko `BackupPanel`. Nazwa bez zmian.
- Pusta tablica: „Brak projektów. Wpisz nazwę powyżej i wybierz plus.”

### `src/ui/AddProjectForm.tsx`

Przycisk zatwierdzający pokazuje ikonę plus i ma `aria-label="Dodaj"`. Pole „Nowy projekt”, Enter, błędy i fokus działają jak dotąd.

### `src/ui/icons.tsx`, `src/ui/App.css`

- Nowe `PlusIcon` i `RefreshIcon` w stylu pozostałych.
- Nagłówek zawija się: gdy ikony nie mieszczą się obok tytułu, schodzą do drugiego wiersza, wyrównane do prawej. Na desktopie zostaje jeden wiersz.
- Plus: 44 × 44 px, ikona 20 px, zawsze w jednym wierszu z polem, także przy 320 px.

## Przypadki brzegowe

| Sytuacja | Zachowanie |
| --- | --- |
| Klik odświeżania w trakcie limitu | jak dziś: komunikat „GitHub ograniczył liczbę zapytań…”, a pod nim godzina kolejnej próby |
| Klik odświeżania przy otwartym panelu | panel się zamyka, dane się pobierają |
| Inne okno usuwa ostatnie repo albo psuje zapis, fokus na odświeżaniu | ikona znika, fokus na `main`; otwarty panel ustawień zostaje |
| Inne okno zmienia dane tak, że znika „Wyczyść filtr”, „Pokaż wszystkie” albo formularz z fokusem | fokus na `main` |

## Pliki

Utwórz:

- `src/ui/useReturnFocusToMain.ts`
- `src/ui/GithubRefreshButton.tsx`, `src/ui/GithubRefreshButton.test.tsx`
- `src/ui/ShowAllButton.tsx`

Zmień nazwę i treść: `src/ui/GithubBar.tsx` → `src/ui/GithubLimit.tsx`, `src/ui/GithubBar.test.tsx` → `src/ui/GithubLimit.test.tsx`.

Zmień: `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`, `src/ui/AddProjectForm.tsx`, `src/ui/IconPanel.tsx`, `src/ui/icons.tsx`.

Pozostałe pliki repo bez zmian (w tym `AddProjectForm.test.tsx`, `IconPanel.test.tsx`, `BackupPanel`, `src/app/`, `package.json`).

## Wpływ na testy

Istniejące testy zmieniają się tylko tak:

- `GithubLimit.test.tsx`: nowa nazwa komponentu, bez propsów `loading` i `onRefresh`.
- `App.test.tsx`: odświeżanie bez otwierania ustawień, a panel otwiera się dopiero przed eksportem; nowy tekst pustej tablicy; „moves focus to the panel when another window…” oczekuje `main` (i tak się nazywa); „keeps the tools out of the page…” nie obejmuje odświeżania.

## Ograniczenia

- Bez nowych zależności, bez zmian w modelu `Project`, cache GitHuba i w `src/app/`.
- Poza zakresem: chowanie formularza „Nowy projekt” za ikoną, zmiana przełącznika motywu, ikony na kartach, dymki z opisem.

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test `GithubRefreshButton`: oba wiersze tabeli stanów; fokus zostaje na przycisku po przejściu w `loading` i z powrotem.
- [ ] Test `App`: ikona odświeżania jest na starcie bez otwierania panelu i nie ma jej w panelu ustawień; klik pokazuje „Pobieram dane z GitHuba…”, potem wynik; tekst o limicie widać przy zamkniętych panelach; bez repo i przy uszkodzonym zapisie nie ma ikony ani tekstu.
- [ ] Test `App`: każdy przypadek utraty fokusu z tabeli przypadków brzegowych kończy z fokusem na `main`.
- [ ] `git grep GithubBar -- src` → brak wyników.
- [ ] `npm run build` i `npm run preview` w Chromium (opis w raporcie), 320, 360 i 1280 px, oba motywy: brak poziomego przewijania; plus obok pola, ikona wyraźna; ikony min. 44 × 44 px; całość klawiaturą z widocznym fokusem; obrót ikony, a przy ograniczonym ruchu jego brak.
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

## Review Focus

- Fokus nie ginie, gdy ikona, przycisk filtra albo formularz znika przez inne okno.
- Stan pobierania widać i słychać bez animacji.
- Informacja o limicie jest widoczna bez otwierania panelu.
- Panel ustawień z podglądem importu nie zamyka się, gdy ikona odświeżania znika lub zmienia stan.
