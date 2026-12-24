# PLAN.md — Consol, MVP (Etap 1)

Jedno źródło prawdy dla zakresu, stacku, architektury, modelu danych, zadań i decyzji. Status sekcji: **[propozycja]** (czeka na akceptację Dawida) albo **[zatwierdzone]**.

## Cel [zatwierdzone]

Jeden ekran, na którym widzę stan wszystkich moich projektów: co jest w toku, co prawie gotowe, co zamknięte i co czeka w kolejce pomysłów, a przy każdym projekcie: na jakim jestem etapie, co ostatnio się zmieniło, jaki jest następny krok i gdzie kliknąć (repo, PR, wdrożenie).

## Zakres MVP [zatwierdzone]

1. **Tablica kart** — 1 projekt = 1 karta: nazwa, status (`aktywny` / `prawie gotowy` / `zakończony` / `pomysł`), aktualny etap/zadanie, ostatnie zmiany (do 3 najnowszych), następny krok, szybkie linki (repo, PR, wdrożenie). Na start dane realne z pliku startowego (Learnter, Ideas, Menu, Capital).
2. **Edycja karty** — zmiana statusu, etapu, następnego kroku, linków i notatek; dopisanie wpisu do „Ostatnich zmian”. Zapis lokalny, zostaje po odświeżeniu.
3. **Dodawanie i usuwanie projektu** — nowy pomysł w kilka sekund (sama nazwa wystarczy); usuwanie po potwierdzeniu.
4. **Filtr statusu** — szybki podgląd np. tylko aktywnych; domyślnie wszystkie, ułożone wg statusu.
5. **Kopia JSON** — eksport do pliku i import z pliku (walidacja całego pliku przed zapisem).

Poza MVP (Etap 2, małe zadania): odczyt z GitHub API (ostatnie commity, otwarte PR-y, status CI), szablony promptów dla ról (kopiuj do schowka), PWA + GitHub Pages, motyw ciemny. Poza zakresem: własny czat AI, konta, serwer, synchronizacja między urządzeniami.

## Stack [zatwierdzone]

Ten sam sprawdzony zestaw co w Ideas i Learnter (działa na Windows z blokadą `.node`):

- **React 19 + TypeScript `~6.0` (strict) + Vite 7**, `rollup` nadpisany na `@rollup/wasm-node` (Vite 8 używa natywnego `rolldown`).
- Node.js **26 LTS** (`.nvmrc`) przez `fnm`.
- **Vitest**; komponenty: React Testing Library + `user-event` w `jsdom` włączanym per plik (`// @vitest-environment jsdom`).
- **ESLint + Prettier**; zwykły CSS z custom properties, bez bibliotek UI.
- Zależności runtime: tylko `react`, `react-dom`.
- CI (GitHub Actions): job `checks` na Ubuntu (typecheck, lint, format, testy, build) i job `windows` (`npm ci`, brak `*.node`, testy, build).

## Architektura [zatwierdzone]

```
src/
  domain/   # typ Project, etykiety statusów, sortowanie, walidacja, format kopii; dane startowe
  storage/  # ProjectRepository: localStorage + in-memory (testy)          — od T02
  app/      # ProjectService: use-case'y domena + storage, powiadamianie UI — od T02
  ui/       # komponenty React; korzystają z app/ i typów domain/
  main.tsx  # jedyne miejsce składania storage → app → ui
```

- Kierunek zależności: `ui → app → domain`, `app → storage`. `domain` nie importuje innych warstw; `now` i `newId` przychodzą w argumentach.
- T01 pokazuje karty prosto z danych startowych (`domain/seedProjects.ts`), bez storage. T02 dodaje storage: przy pierwszym uruchomieniu (brak klucza) zapisuje dane startowe, potem czyta wyłącznie zapis.
- Integracja z GitHub (Etap 2) to osobna warstwa `src/github/` za interfejsem, wołana z `app/`; wynik w lokalnym cache, karta działa bez sieci.

## Model danych [zatwierdzone]

```ts
type ProjectStatus = 'active' | 'almostDone' | 'done' | 'idea';
// etykiety UI: aktywny | prawie gotowy | zakończony | pomysł
// kolejność na tablicy: active → almostDone → idea → done, w grupie wg name (pl, bez wielkości liter)

type ProjectLinks = {
  repo: string | null;    // https://…, null = brak
  pr: string | null;      // https://…, null = brak
  deploy: string | null;  // https://…, null = brak
};

type ProjectChange = {
  date: string;           // 'YYYY-MM-DD' (data lokalna)
  text: string;           // przycięty, 1–200 znaków
};

type Project = {
  id: string;             // slug [a-z0-9-], unikalny (np. 'menu'); nowe projekty: z nazwy + sufiks przy kolizji
  name: string;           // przycięty, 1–60 znaków
  status: ProjectStatus;
  stage: string;          // aktualny etap/zadanie, 0–120 znaków ('' = brak)
  nextStep: string;       // 0–200 znaków ('' = brak)
  recentChanges: ProjectChange[]; // najnowsze pierwsze, maks. 10 w zapisie, karta pokazuje 3
  links: ProjectLinks;
  notes: string;          // 0–2000 znaków ('' = brak); edycja od T02
  updatedAt: number;      // epoch ms
};

type ConsolBackup = {     // plik eksportu/importu (T05)
  format: 'consol-backup';
  version: 1;
  exportedAt: number;
  projects: Project[];
};
```

- Storage (T02): jeden klucz `localStorage` `consol.projects.v1` z `{ version: 1, projects: Project[] }`.
- Linki tylko `https:`; inny schemat jest odrzucany przy walidacji i nie trafia do `href`.

## Wygląd [zatwierdzone]

- Spokojny „kokpit”: jasne tło, białe karty z delikatnym cieniem, siatka `auto-fill` (karta min. ~280 px): 1 kolumna na telefonie, 3 na desktopie.
- Status jako plakietka z tekstem i kolorem: aktywny — niebieski, prawie gotowy — bursztynowy, zakończony — zielony, pomysł — szary; kontrast tekstu plakietki ≥ 4.5:1.
- Typografia systemowa; nazwa projektu wyraźna, etap i następny krok jako opisane wiersze („Etap”, „Następny krok”), linki jako małe przyciski-odnośniki.

## Przypadki brzegowe [zatwierdzone]

- **Brak pola** — pusty etap, następny krok lub brak zmian: karta pokazuje „—” w danym wierszu, układ się nie rozjeżdża; brak linku = brak przycisku.
- **Linki** — otwierane w nowej karcie z `rel="noopener noreferrer"`; adres spoza `https:` nie trafia do `href`.
- **Długie teksty** — długie nazwy i słowa bez spacji zawijają się bez poziomego przewijania przy 360 px.
- **Pusta tablica / pusty filtr** (od T03/T04) — osobny komunikat z jedną akcją.
- **Uszkodzony zapis** (od T02) — komunikat błędu, dane w storage nie są nadpisywane danymi startowymi.
- **Import** (T05) — wszystko albo nic; obcy lub nowszy format odrzucony z komunikatem; podgląd liczby projektów przed potwierdzeniem.

## Zadania [zatwierdzone]

| ID | Zadanie | Zależy od |
| -- | ------- | --------- |
| T01 | Szkielet + CI (Ubuntu i Windows) + model `Project`, dane startowe i tablica kart (tylko odczyt) | — |
| T02 | Storage `localStorage` + `ProjectService`; edycja karty (status, etap, następny krok, linki, notatki, nowy wpis zmian) | T01 |
| T03 | Dodawanie i usuwanie projektu | T02 |
| T04 | Filtr statusu i liczniki statusów w nagłówku | T02 |
| T05 | Eksport i import kopii JSON | T02 |
| T06 | (Etap 2) GitHub: ostatnie commity, otwarte PR-y i status CI publicznych repo, z cache | T05 |
| T07 | (Etap 2) Szablony promptów ról (Architekt, Budowniczy, review) z kopiowaniem do schowka | T02 |
| T08 | (Etap 2) PWA + GitHub Pages | T05 |
| T09 | (Etap 2) Pasek ikon: filtr i ustawienia w panelach, motyw jasny i ciemny | T07, T08 |
| T10 | (Etap 2) Ikona plus zamiast „Dodaj”, odświeżanie GitHuba ikoną w nagłówku | T09 |
| T11 | (Etap 2) Dopracowanie interfejsu według apple-design | T10 |

Specyfikacje: `docs/tasks/`. Kolejną Architekt pisze po merge poprzedniego zadania; zadanie z kilkoma warstwami dostaje plan `TNN-slug.plan.md` (skill `writing-plans`).

## Decyzje

Nowe wiersze dostają status `propozycja`; `zatwierdzone` tylko po słowach Dawida.

| Data | Decyzja | Status |
| ---- | ------- | ------ |
| 2026-12-19 | D1. Role, cykl zadania i formaty wg `AGENTS.md` i skilla `duet-workflow`; `CLAUDE.md` tylko importuje `AGENTS.md`. Budowniczy sam tworzy gałąź i PR | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-19 | D2. Skille w `.claude/skills/` skopiowane z repo Ideas: `duet-workflow`, `writing-for-agents`, `writing-plans`, `find-skills`, `handoff`, `tdd`, `frontend-design`, `vercel-react-best-practices`, `web-design-guidelines` | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-19 | D3. Stack jak w Ideas (Vite 7 + `@rollup/wasm-node`, TS `~6.0`, React 19, Node 26 przez `fnm`); LF w repo; CI z jobem `windows` i skryptem `npm run check` od T01 | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-19 | D4. Storage: `localStorage`, jeden klucz `consol.projects.v1` za interfejsem `ProjectRepository`; dane startowe zapisywane tylko przy pierwszym uruchomieniu | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-19 | D5. Model `Project` jak w „Model danych”: `id` = slug, statusy po angielsku w kodzie i po polsku w UI, `recentChanges` jako lista wpisów z datą (pod przyszły odczyt z GitHub) | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-19 | D6. Bez własnego czatu AI; GitHub API i szablony promptów jako zadania Etapu 2 (T06, T07) | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-19 | D7. Repo `KokkerStar/Consol`, nazwa aplikacji „Consol”, teksty UI po polsku wpisane w komponentach (bez i18n) | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-19 | D8. Capital w danych startowych ma status `aktywny` (repo ma zrobione T01–T06 Etapu 1, budżet to Etap 2 tego samego repo) | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-20 | D9. Edycja w miejscu na karcie (formularz zamiast treści karty, bez okna modalnego); cały formularz zapisywany jedną operacją `ProjectService.updateProject`; `parseProjects` w domenie waliduje zapis (i później import T05); błąd odczytu → komunikat bez tablicy i bez nadpisania, błąd zapisu → komunikat w formularzu | zatwierdzone (Dawid, 2026-12-20) |
| 2026-12-23 | D10. Dwa okna z Consolem: każdy zapis zaczyna od świeżego odczytu `localStorage`, a zdarzenie `storage` odświeża widok (`ProjectService.refresh`); ta sama karta edytowana w dwóch oknach → wygrywa ostatni zapis. Zablokowany `localStorage` → komunikat błędu odczytu | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D11. Dodawanie: stałe pole z samą nazwą nad tablicą, nowy projekt ma status `pomysł`; usuwanie: przycisk na karcie z potwierdzeniem w miejscu, bez okna modalnego i bez cofania | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D12. Filtr statusu: liczniki w nagłówku są zarazem przyciskami filtra, jeden wybór naraz; filtr żyje tylko w otwartym oknie i po odświeżeniu wraca na „Wszystkie”; dodanie projektu przy filtrze, który go ukrywa, przełącza na „Wszystkie” | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D13. Otwarty formularz edycji zostaje na tablicy mimo filtra; gdy projekt usunięto w innym oknie, formularz pokazuje komunikat i pozwala skopiować tekst, bez zapisu i bez przywracania projektu | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D14. Import kopii zastępuje całą tablicę po podglądzie i potwierdzeniu, bez łączenia z obecnymi projektami i bez cofania; działa też przy uszkodzonym zapisie i jest jedyną ścieżką, która może go nadpisać | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D15. Import czeka, aż w tym oknie nie będzie otwartych formularzy edycji: „Zastąp projekty” pokazuje wtedy komunikat i niczego nie zmienia, żeby nie zgubić wpisanego tekstu | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D16. Dane z GitHuba bez logowania i bez tokenu, więc tylko publiczne repo i limit 60 zapytań na godzinę; pobierane przy otwarciu, gdy są starsze niż 30 minut, oraz przyciskiem; do GitHuba trafia wyłącznie nazwa repo z linku na karcie | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D17. Dane z GitHuba to osobna sekcja karty tylko do odczytu, w osobnym cache `consol.github.v1` (typ `GithubSnapshot` w specyfikacji T06); model `Project`, ręczne „Ostatnie zmiany” i kopia JSON zostają bez zmian | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D18. Publikacja na GitHub Pages (`https://kokkerstar.github.io/Consol/`) przez GitHub Actions przy każdym merge na `main`, po przejściu `npm run check`; strona jest publiczna, dane zostają w przeglądarce, a projekty między wersją lokalną, Pages i telefonem przenosi się eksportem i importem kopii | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D19. PWA bez nowych zależności: ręczny `public/sw.js`, strona najpierw z sieci, bez sieci z cache; pod wspólną domeną `kokkerstar.github.io` Consol używa i czyści tylko cache z prefiksem `consol-` | zatwierdzone (Dawid, 2026-12-23) |
| 2026-12-23 | D20. Szablony promptów są stałe w kodzie i kopiowane z karty projektu z repo na GitHubie: trzy przyciski (Architekt, Budowniczy, Review) wypełnione adresem repo, numerem PR-a, etapem i następnym krokiem; zadanie wybiera agent na podstawie repo, a teksty z GitHuba (tytuły PR-ów i commitów) nie wchodzą do promptu | zatwierdzone (Dawid, 2026-12-24) |
| 2026-12-24 | D21. Filtr oraz kopia danych z odświeżaniem GitHuba są w dwóch niemodalnych panelach za ikonami w nagłówku; zastępuje z D12 miejsce filtrów (liczniki jako przyciski w nagłówku), reszta D12 zostaje. Wybrany filtr jest widoczny bez otwierania panelu; import jest dostępny także przy uszkodzonym zapisie | zatwierdzone (Dawid, 2026-12-24) |
| 2026-12-24 | D22. Motyw jasny i ciemny: do pierwszego wyboru jak w systemie, potem wybór użytkownika w osobnym kluczu `consol.theme.v1`, poza modelem `Project` i kopią JSON; przełącznik ma dwie pozycje, bez „jak w systemie” | zatwierdzone (Dawid, 2026-12-24) |
| 2026-12-24 | D23. Odświeżanie danych z GitHuba jest ikoną w nagłówku, a tekst o limicie zapytań stoi pod komunikatem w nagłówku; zmienia z D21 miejsce odświeżania (panel ustawień), reszta D21 zostaje. „Dodaj” to ikona plus obok pola, formularz „Nowy projekt” zostaje na wierzchu (D11). Na telefonie ikony są w osobnym wierszu pod tytułem | zatwierdzone (Dawid, 2026-12-24) |
| 2026-12-24 | D24. Wygląd i ruch według skilla `apple-design`: przyklejony półprzezroczysty nagłówek (na telefonie zostaje sam wiersz ikon), panele wyrastające z ikon, reakcja na naciśnięcie, przenikanie motywu, tylko w CSS i API przeglądarki, bez biblioteki animacji. Skill nie jest kopiowany do repo | propozycja |
