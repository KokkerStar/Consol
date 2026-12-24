# T11 — Dopracowanie interfejsu według apple-design

## Status

proposed · polecenie Dawida z 2026-12-24 („użyj skilla apple-design i sprawdź aplikację; jeśli są rekomendowane jakieś zmiany, wprowadź je”) · spec i kod są w jednym PR, akceptacją jest merge

## Cel

Interfejs reaguje od razu na dotyk, narzędzia są pod ręką w każdym miejscu strony, a panele pokazują, skąd się wzięły.

## Kontekst

- Zakres, warstwy, model danych: `PLAN.md` (D21, D22, D23 oraz nowe D24).
- Źródło zaleceń: skill [`apple-design`](https://github.com/emilkowalski/skills), uruchamiany przez `npx skills use`, bez kopii w repo.
- Domyka ryzyko 2 z review PR #21 (wynik odświeżania zastępuje nowszy komunikat). Ryzyko 2 z review PR #19 zamknęło T10.

## Kontrakty

| Zalecenie | Zachowanie |
| --- | --- |
| Reakcja na naciśnięcie | każdy przycisk i link-przycisk od razu lekko się zmniejsza i ciemnieje (`:active`); link tekstowy do PR-a lub commita dostaje tło i podkreślenie, bez zmiany układu; style `:hover` działają tylko przy `hover: hover`, więc nie zostają po dotknięciu |
| Materiał i głębia | nagłówek jest przyklejony, półprzezroczysty, z rozmyciem i miękką krawędzią; do 480 px szerokości tytuł odjeżdża, a zostaje wiersz ikon |
| Stałe miejsce w przestrzeni | panel wyrasta z ikony, która go otworzyła, i tą samą drogą znika; animację można odwrócić w trakcie |
| Zmiana motywu | przenikanie 200 ms przez View Transitions; bez wsparcia przeglądarki zmiana natychmiastowa |
| Ustawienia dostępności | `prefers-reduced-motion`: bez skali i ruchu, zostaje przenikanie i przyciemnienie; `prefers-reduced-transparency`: pełne tła; `prefers-contrast: more`: pełne tła i mocniejsze ramki |
| Komunikaty | wynik odświeżania GitHuba nie zastępuje nowszego komunikatu |

`IconPanel`: po zamknięciu panel jest od razu `hidden` i `inert`, a jego treść znika z DOM dopiero przy następnym otwarciu, które zaczyna od nowa.

## Przypadki brzegowe

| Sytuacja | Zachowanie |
| --- | --- |
| Panel wyższy niż okno | przewija się w środku |
| Fokus klawiaturą na elemencie karty pod nagłówkiem | strona przewija się tak, że element jest widoczny |
| Fokus lub klik na ikonie nagłówka po przewinięciu | strona zostaje w miejscu |
| Komunikat w jednej linii | treść pod nagłówkiem się nie przesuwa |
| Tekst powiększony do 200% na telefonie | tytuł i podtytuł zawijają się i nie nachodzą na ikony |

## Świadomie pominięte

- Gesty, sprężyny i pęd: aplikacja nie ma niczego do przeciągania.
- Cofanie usunięcia zamiast potwierdzenia: zmienia D11, osobna decyzja.
- Haptyka i dźwięk.

## Pliki

`src/ui/App.css`, `src/ui/App.tsx`, `src/ui/IconPanel.tsx`, `src/ui/applyTheme.ts`, `src/main.tsx`, testy `App`, `IconPanel`, `applyTheme`; `PLAN.md`, `docs/tasks/T10-add-refresh-icons.md` (status).

## Kryteria akceptacji

- [ ] `npm run check` zielone, bez nowych zależności.
- [ ] Testy: nowszy komunikat zostaje; zamknięty panel jest `inert` i otwiera się od nowa; motyw zmienia się także bez View Transitions i przy pominiętej animacji.
- [ ] Chromium, 320, 390, 844 × 390 i 1280 px, oba motywy: brak poziomego przewijania, nagłówek przyklejony, panele mieszczą się w oknie, fokus nie chowa się pod nagłówkiem.
- [ ] CI zielone (oba joby) na SHA z raportu.
