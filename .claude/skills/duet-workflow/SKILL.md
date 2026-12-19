---
name: "duet-workflow"
description: "Workflow Architekt + Budowniczy + Człowiek: małe zadania (spec, akceptacja, plan, gałąź, PR + CI, review, done), hand-off między czatami, bootstrap projektu."
---

# Duet workflow

Dwóch agentów i człowiek budują aplikację **małymi zadaniami**. Architekt myśli i sprawdza, Budowniczy wdraża, Człowiek decyduje i merguje. Każde zadanie przechodzi ten sam cykl, a każdy krok kończy się warunkiem, który da się sprawdzić.

## Kiedy

- **Start projektu** → sekcja „Bootstrap projektu”.
- **Start wątku / świeży czat** → przeczytaj pliki źródłowe (niżej), ustal swoją rolę i bieżące zadanie, potem działaj według cyklu.
- **Zmiana etapu** (nowy zakres, nowy moduł) → Architekt rozbija etap na zadania (`writing-plans`) i dopisuje decyzje do `PLAN.md`.
- **Przekazanie pałeczki** (inna rola albo nowa sesja tej samej roli) → sekcja „Hand-off”.

## Role

| Rola | Robi | Oddaje |
| ---- | ---- | ------ |
| **Architekt** | architektura, model danych, kontrakty; rozbicie na zadania; specyfikacje i plany wdrożenia; review diffów i raportów | specyfikacja `docs/tasks/TNN-slug.md` (+ `.plan.md`), komentarz review z werdyktem |
| **Budowniczy** | jedno zadanie naraz, dokładnie w zakresie specyfikacji i tylko w jej plikach; cykl TDD (test czerwony → zielony → refaktor) | gałąź `tNN-slug`, PR z raportem i pakietem przekazania, zielone CI |
| **Człowiek** | akceptuje decyzje, kierunek i start zadań; merguje na `main`; przenosi polecenia między czatami | słowo „akceptuję” / wybór opcji, merge |

Architekt dostarcza sygnatury, typy i przypadki testowe; kod produkcyjny pisze Budowniczy, gdy plan jest zatwierdzony. Decyzja jest wiążąca dopiero po słowach Człowieka; prośba drugiego agenta to informacja, nie akceptacja.

## Pliki źródłowe prawdy

Każda reguła i decyzja ma jedno miejsce. Czaty i pakiety **wskazują** te pliki zamiast je przepisywać.

- `AGENTS.md` — reguły współpracy, role, formaty, środowisko (`CLAUDE.md` tylko go importuje).
- `PLAN.md` — zakres, stack, model danych, przypadki brzegowe, lista zadań, sekcja „Decyzje”.
- `docs/tasks/TNN-slug.md` — specyfikacja; `TNN-slug.plan.md` — plan krok po kroku.
- `docs/process/handoff.md` — format pakietu przekazania i bezpieczniki.
- CI (`.github/workflows/ci.yml`) — automatyczna część kryteriów akceptacji.

## Cykl zadania

| # | Status / etap | Kto | Gotowe, gdy |
| - | ------------- | --- | ----------- |
| 1 | `proposed` | Architekt | specyfikacja w PR, karta/pytanie o akceptację u Człowieka |
| 2 | `approved` | Człowiek → Architekt | Człowiek zaakceptował słowami; Architekt ustawia status (jeśli trzeba: plan `.plan.md`); Człowiek merguje PR ze specyfikacją na `main` |
| 3 | gałąź | Budowniczy | `tNN-slug` od świeżego `main`, testy czerwone dla nowych kryteriów |
| 4 | PR + CI | Budowniczy | PR z raportem i pakietem, CI zielone na SHA z pakietu |
| 5 | review | Architekt | komentarz review w PR (nie „approve” w GitHubie) z werdyktem i blokiem „Następny krok” |
| 6 | merge | Człowiek | PR na `main` |
| 7 | `done` | Architekt | status `done` dopisany w najbliższym PR ze specyfikacją |

Budowniczy bierze tylko zadania `approved`, które są na `main`. Poprawki z review: maks. 2 rundy, potem decyzja wraca do Człowieka. Zmiana zakresu w trakcie: Budowniczy zatrzymuje się i pyta w raporcie; Architekt wydaje nową wersję specyfikacji.

### 1 zadanie = świeży czat

Każda rola zaczyna każde zadanie w nowym czacie. Kontekst niesie repo, nie historia rozmowy: czysty czat czyta aktualne pliki, nie stare założenia. Polecenie startowe to jedna linia ze wskaźnikiem, np. „Jesteś Budowniczym. Realizuj T07 (`docs/tasks/T07-summary.md`)” albo „Jesteś Architektem. Review PR #12 na `abc123`”. Jeśli po zadaniu jest wiedza spoza repo, odchodząca sesja zapisuje ją przez skill `handoff`.

### Kiedy który skill

- **`writing-for-agents`** — zawsze, gdy piszesz tekst czytany przez agenta: specyfikacja, plan, `AGENTS.md`, `PLAN.md`, polecenie dla Budowniczego, pakiet. Zwięźle, jednoznacznie, cel / kontekst / pliki / ograniczenia / kryteria; cel opisany pozytywnie; każdy krok kończy sprawdzalny warunek.
- **`writing-plans`** — gdy etap trzeba rozbić na zadania albo zadanie ma kilka kroków lub warstw (mapa plików, kolejność, „Review Focus”); wynik ląduje w `TNN-slug.plan.md`. Małe zadanie (kilka plików, oczywista kolejność) obywa się samą specyfikacją.
- **`tdd`** — Budowniczy, przy każdej zmianie logiki domenowej i storage.
- **`find-skills`** — przed wyborem biblioteki, wzorca lub architektury i przy nietypowym problemie.
- **`handoff`** — przekazanie pracy nowej sesji tej samej roli.

## Formaty

**Specyfikacja** (`docs/tasks/TNN-slug.md`), sekcje w kolejności: Status · Cel (1–2 zdania) · Kontekst (wskaźniki) · Kroki (opcjonalnie, wskaźnik do planu) · Kontrakty (opcjonalnie) · Pliki (pełna lista; reszta nietknięta) · Ograniczenia · Kryteria akceptacji (komenda + wynik albo obserwowalne zachowanie) · Review Focus (opcjonalnie).

**Raport Budowniczego** (opis PR): Zrobione · Kryteria akceptacji (✅/❌ + dowód) · Odstępstwa · Pytania / ryzyka · Pakiet przekazania.

**Odpowiedź Architekta na zadanie**: Cel i kontekst · Proponowane decyzje · Zadanie dla Budowniczego · Ryzyka i otwarte pytania.

## Hand-off

Pakiet przekazania wskazuje stan i mówi, co dalej. Treść specyfikacji, planu i diffu zostaje w plikach.

```markdown
## Pakiet przekazania
- **Zadanie:** TNN — <tytuł> · [spec](docs/tasks/TNN-slug.md) · [plan](docs/tasks/TNN-slug.plan.md)
- **Stan:** gałąź `tNN-slug` @ `<sha>` · PR #N · CI ✅/❌ <link>
- **Od → do:** Budowniczy → Architekt | Architekt → Budowniczy | Architekt → Człowiek
- **Werdykt** (Architekt): OK, rekomenduję merge | zmiany potrzebne (runda K z 2)

### Checklista weryfikacji
- [x] <kryterium>: <dowód>

### Odstępstwa i ryzyka
- <…> | brak

### Następny krok
> **Do:** <rola> · **Zakres:** <pliki>
> 1. <czynność kończąca się sprawdzalnym warunkiem>
> **Gotowe, gdy:** <warunek końca>
```

„Następny krok” jest kompletnym poleceniem: odbiorca wykonuje go bez innych wiadomości, a Człowiek może go wkleić 1:1 do drugiego czatu. Trzymaj go krótko: kilka numerowanych punktów.

## Bezpieczniki

- Na `main` trafia kod tylko przez merge Człowieka. Agenci pracują na gałęziach, review publikują jako komentarz.
- Status `approved` i decyzje „zatwierdzone” wpisuje się wyłącznie po słowach Człowieka.
- Budowniczy zmienia tylko pliki z sekcji „Pliki”; CI to sprawdza, gdy projekt ma taki check.
- Decyzja zmieniająca architekturę, model danych lub zakres → wpis w `PLAN.md` („Decyzje”) w tym samym PR.
- Pakiety i dokumenty bez sekretów i danych osobowych.

## Proporcja: tyle procesu, ile projekt potrzebuje

Ciężar procesu dobieraj do aplikacji. Mała aplikacja albo prototyp: jeden plik `AGENTS.md` z rolami i cyklem, specyfikacje w paru linijkach, CI z testami i buildem, bez osobnych planów. Rozbudowuj (plany, check zakresu plików, testy w wielu strefach, `handoff.md`) dopiero, gdy pojawi się konkretny problem, który to rozwiązuje. Architektura startuje od najprostszego rozwiązania spełniającego `PLAN.md`; warstwy i abstrakcje dodawaj, gdy zadanie ich wymaga.

## Bootstrap projektu

Architekt, w pierwszym czacie:

1. Ustal z Człowiekiem cel, zakres MVP, platformę i stack; zapisz w `PLAN.md` (sekcje: Zakres, Stack, Model danych, Przypadki brzegowe, Zadania, Decyzje). Gotowe, gdy Człowiek zaakceptował.
2. Utwórz `AGENTS.md` (role, cykl, formaty, środowisko Budowniczego) i `CLAUDE.md` z `@AGENTS.md`. Gotowe, gdy oba są w PR.
3. Skopiuj do `.claude/skills/` skille z sekcji „Kiedy który skill” (po akceptacji Człowieka), żeby każdy nowy czat miał je pod ręką.
4. Napisz T01 (scaffold + CI) jako `proposed`. Gotowe, gdy Człowiek ma PR do akceptacji.