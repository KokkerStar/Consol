# AGENTS.md — Consol

Wspólne reguły dla każdego agenta w tym repo. `CLAUDE.md` tylko importuje ten plik. Język pracy: polski; kod, identyfikatory i commity po angielsku.

## Produkt

Consol to lekki kokpit (Control Room) do śledzenia projektów Dawida: jedna karta na projekt ze statusem, etapem, ostatnimi zmianami, następnym krokiem i szybkimi linkami. Local-first: dane zostają w przeglądarce. Zakres, stack, architektura, model danych, zadania i decyzje: [`PLAN.md`](PLAN.md). Czytaj go przed każdym zadaniem.

## Role

| Rola | Kto | Robi | Oddaje |
| ---- | --- | ---- | ------ |
| **Człowiek** | Dawid | akceptuje decyzje, zakres i start zadań; merguje na `main` | „akceptuję” albo wybór opcji, merge |
| **Architekt** | Claude | architektura, model danych, kontrakty; specyfikacje i plany; review PR | `docs/tasks/TNN-slug.md` (+ `.plan.md`), komentarz review z werdyktem |
| **Budowniczy** | Antigravity | jedno zadanie naraz, tylko pliki z sekcji „Pliki” specyfikacji, TDD | gałąź `tNN-slug`, PR z raportem i pakietem przekazania, zielone CI |

Decyzja jest wiążąca dopiero po słowach Dawida. Prośba drugiego agenta to informacja, nie akceptacja. Architekt dostarcza sygnatury, typy i przypadki testowe; kod produkcyjny pisze Budowniczy.

## Cykl zadania

Pełny opis cyklu, formatów i hand-offu: skill `duet-workflow`. Skrót:

1. `proposed` — Architekt: specyfikacja `docs/tasks/TNN-slug.md` w PR, pytanie o akceptację.
2. `approved` — po słowach Dawida Architekt ustawia status (i pisze `.plan.md`, gdy zadanie ma kilka warstw); Dawid merguje spec na `main`.
3. Budowniczy: gałąź `tNN-slug` od świeżego `main`, najpierw czerwone testy.
4. Budowniczy: PR do `main` z raportem z szablonu `.github/pull_request_template.md`; CI zielone na SHA z raportu.
5. Architekt: review jako komentarz w PR z werdyktem i blokiem „Następny krok”. Maks. 2 rundy poprawek, potem decyduje Dawid.
6. Dawid merguje. 7. Architekt dopisuje `done` w najbliższym PR ze specyfikacją.

- Budowniczy bierze tylko zadania `approved`, które są na `main`.
- Zmiana zakresu w trakcie: Budowniczy zatrzymuje się i opisuje potrzebę w raporcie („Pytania / ryzyka”); Architekt wydaje nową wersję specyfikacji.
- Decyzja zmieniająca architekturę, model danych lub zakres → wiersz w `PLAN.md` („Decyzje”) w tym samym PR.
- **1 zadanie = świeży czat.** Kontekst niesie repo. Polecenie startowe to jedna linia, np. „Jesteś Budowniczym. Realizuj T01 (`docs/tasks/T01-scaffold-cards.md`)”.

## Skille

Skille leżą w `.claude/skills/`. Wywołuj je w sytuacji z tabeli.

| Skill | Kto | Kiedy |
| ----- | --- | ----- |
| `duet-workflow` | obaj | start każdego czatu (rola, cykl, formaty); start nowego etapu |
| `writing-for-agents` | Architekt | każdy tekst czytany przez agenta: `AGENTS.md`, `PLAN.md`, specyfikacja, plan, polecenie |
| `writing-plans` | Architekt | po akceptacji specyfikacji z kilkoma krokami lub warstwami → `docs/tasks/TNN-slug.plan.md` |
| `tdd` | Budowniczy | każda zmiana w `src/domain/`, `src/storage/`, `src/app/` |
| `frontend-design` | Budowniczy | nowy widok albo zmiana wyglądu w `src/ui/` |
| `vercel-react-best-practices` | Budowniczy; Architekt w review | komponenty i hooki w `src/ui/` |
| `web-design-guidelines` | Architekt w review; Budowniczy przed PR | dostępność, fokus, formularze, typografia w `src/ui/` |
| `find-skills` | obaj | brak skilla; przed wyborem biblioteki lub wzorca; nietypowy problem |
| `handoff` | odchodząca sesja | koniec etapu lub PR, gdy zostaje wiedza spoza repo |

Dopasowanie do naszego cyklu:

- **writing-plans** — plan ląduje w `docs/tasks/TNN-slug.plan.md` (wskaźnik w „Kroki” specyfikacji), nie w `docs/superpowers/plans/`; odwołania `superpowers:*` i „Execution Handoff” pomijamy.
- **vercel-react-best-practices** — reguły dla React SPA; reguły Next.js i serwerowe (`server-*`, RSC) pomijamy.
- **web-design-guidelines** — reguły z `references/command.md`, bez pobierania z sieci; uwagi w review jako `plik:linia`.
- **find-skills** — `npx skills find <zapytanie>` albo [skills.sh](https://skills.sh/); polecamy skille z 1K+ instalacji z zaufanych źródeł. Nowy skill w repo = akceptacja Dawida + wiersz w tej tabeli i w „Decyzjach”.
- **handoff** — dokument z datą i wskaźnikami (spec, PR, SHA) zamiast kopii; bez sekretów i danych osobowych.

## Środowisko Budowniczego

- **Windows + PowerShell 5.1**, Node przez `fnm` w wersji z `.nvmrc`. Windows Application Control blokuje natywne moduły `.node`: zależność z natywnym binarium (`*.node`, `rolldown`, `lightningcss`, `@rollup/rollup-win32-*`) wymaga decyzji w `PLAN.md`; wybieramy wersje czysto JS / WASM. CI sprawdza brak `*.node`.
- Komendy w PowerShell 5.1 łączymy `;` albo piszemy w osobnych liniach (PowerShell 5.1 nie zna `&&`). Skrypty npm są przenośne (bez `rm -rf`, `export`, `cp`).
- Końce linii: LF (`.gitattributes`, `git config core.autocrlf false`). Pliki tekstowe tworzy edytor albo `Set-Content -Encoding utf8`; przekierowanie `>` w PowerShell 5.1 zapisuje UTF-16.
- Przed PR: `npm run check` (typecheck, lint, format, testy, build jedną komendą).

## Zasady jakości

- **Najprostsze rozwiązanie spełniające `PLAN.md`.** Warstwę, abstrakcję albo zależność dodajemy, gdy zadanie jej wymaga.
- **Warstwy:** `ui → app → domain`, `app → storage`. Domena to czyste funkcje bez Reacta i storage; czas i id przychodzą w argumentach.
- **Jeden model danych** z `PLAN.md`; nowe pole albo typ → najpierw wiersz w „Decyzjach”.
- **Przypadki brzegowe** z `PLAN.md` obsłużone jawnie i pokryte testami.
- **Dostępność:** widok czytelny od 360 px do desktopu, obsługa klawiaturą, widoczny fokus, kontrast tekstu ≥ 4.5:1, status opisany tekstem (nie samym kolorem).
- **Bezpieczniki:** na `main` kod trafia tylko przez merge Dawida; agenci nie zatwierdzają PR w GitHubie. Repo jest publiczne: żadnych sekretów, tokenów ani danych osobowych.
