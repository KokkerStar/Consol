# T07 — Szablony promptów ról

## Status

approved · kod zmergowany w PR #17 i opublikowany (2026-12-24); `done` po teście kopiowania na telefonie · zaakceptowane przez Dawida 2026-12-24 · plan: [`T07-role-prompts.plan.md`](T07-role-prompts.plan.md)

## Cel

Na karcie projektu jednym kliknięciem kopiuję gotowy prompt startowy dla Architekta, Budowniczego albo review i wklejam go do świeżego czatu. Prompt ma już wpisane repo, numer PR-a oraz etap i następny krok z karty.

## Kontekst

- Zakres, warstwy, model danych: `PLAN.md` (D6, D16, D17, D20).
- Stan wyjściowy: T08 na `main` (PR #15).
- Role i cykl, które opisują prompty: `AGENTS.md`, skill `duet-workflow`.
- Źródło luki w testach: [review PR #15](https://github.com/KokkerStar/Consol/pull/15#issuecomment-8012918948), ryzyko 1. T07 jest ostatnim zadaniem z listy w `PLAN.md`, więc domykamy ją tutaj.
- Fakty, na których stoi projekt:
  - `navigator.clipboard` istnieje tylko w bezpiecznym kontekście (HTTPS albo `localhost`), a przeglądarka może odmówić zapisu.
  - Safari pozwala pisać do schowka tylko bezpośrednio w obsłudze kliknięcia, więc przed `writeText` nie ma żadnego `await`.
  - W publicznym repo PR może otworzyć każdy, a prompt trafia do agenta. Dlatego tytuły PR-ów i commitów nie wchodzą do promptu.
- Skille: `tdd` (domain, ui), `frontend-design` i `vercel-react-best-practices` (ui), `web-design-guidelines` przed PR.

## Kroki

1. **Test service workera:** kolejka zapisów w `sw.test.ts`.
2. **Domena:** `prompts.ts`.
3. **UI:** `copyText`, `PromptSection`, podłączenie w `App`, style.
4. **Checki i PR:** `npm run check` zielone; gałąź `t07-role-prompts`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

Treść testów i wskazówki: [`T07-role-prompts.plan.md`](T07-role-prompts.plan.md).

## Kontrakty

### `src/domain/prompts.ts` (nowy)

```ts
export type PromptRole = 'architect' | 'builder' | 'review';
export const PROMPT_ROLES: readonly PromptRole[]; // kolejność przycisków: jak w typie

/** Numer PR-a do review albo null, gdy nie da się wskazać jednego. */
export function reviewPull(
  repo: RepoRef,
  prLink: string | null,
  snapshot: GithubSnapshot | null,
): number | null;

export function buildPrompt(
  role: PromptRole,
  context: { project: Project; repo: RepoRef; pull: number | null },
): string;
```

**`reviewPull`** — „link PR” to `links.pr` prowadzący do `/pull/{N}` w tym samym repo (`parseRepoRef` + `repoKey`, `N` to dodatnia liczba całkowita, dalsza część ścieżki dowolna). Pierwszy pasujący wiersz:

| Dane | Wynik |
| ---- | ----- |
| `snapshot` ma dokładnie jeden PR i `morePulls: false` | jego numer |
| link PR jest poprawny, a `snapshot` to `null` albo zawiera ten numer | numer z linku |
| pozostałe | `null` |

**`buildPrompt`** — linie rozdzielone `\n`, bez pustych linii i bez `\n` na końcu. `{repo}` = `https://github.com/{owner}/{name}`, złożone z `RepoRef`. `{nazwa}`, `{etap}` i `{krok}` pochodzą z karty; każdy ciąg białych znaków zamienia się w jedną spację, a brzegi są przycięte.

Architekt:

```text
Jesteś Architektem w repo {repo} (projekt „{nazwa}”).
Zacznij od AGENTS.md i PLAN.md. Ustal ostatnie zmergowane zadanie, uwzględnij ryzyka z jego review i oznacz je jako done, jeśli spełnia wszystkie warunki.
Potem napisz specyfikację następnego zadania z planu. Jeśli plan nie ma następnego zadania, zaproponuj mi 2–3 kierunki.
{notatka}
Gotowe, gdy specyfikacja ze statusem proposed jest w PR i czeka na moją akceptację.
```

Budowniczy:

```text
Jesteś Budowniczym w repo {repo} (projekt „{nazwa}”).
Zacznij od AGENTS.md i PLAN.md. Weź jedno zadanie z docs/tasks/, które na main ma status approved i nie ma jeszcze PR-a z kodem.
Jeśli takiego zadania nie ma albo jest ich kilka, zapytaj mnie, zanim zaczniesz.
{notatka}
Gotowe, gdy PR z raportem ma zielone CI.
```

Review, gdy `pull` to numer:

```text
Jesteś Architektem w repo {repo} (projekt „{nazwa}”).
Zrób review PR #{pull}: {repo}/pull/{pull}
Zacznij od AGENTS.md i specyfikacji zadania z docs/tasks/. Jeśli PR jest już zamknięty, napisz to i skończ.
Gotowe, gdy w PR jest komentarz z werdyktem i blokiem „Następny krok”.
```

Review, gdy `pull` to `null`: druga linia brzmi „Znajdź otwarty PR, który czeka na review. Jeśli takiego nie ma albo jest ich kilka, zapytaj mnie, zanim zaczniesz.”, a z trzeciej znika drugie zdanie.

`{notatka}` zależy od pól karty; przy obu pustych cała linia znika:

| Pola | Linia |
| ---- | ----- |
| etap i krok | `Notatka z mojej tablicy (gdy różni się od repo, wygrywa repo): etap „{etap}”; następny krok „{krok}”.` |
| tylko etap | `Notatka z mojej tablicy (gdy różni się od repo, wygrywa repo): etap „{etap}”.` |
| tylko krok | `Notatka z mojej tablicy (gdy różni się od repo, wygrywa repo): następny krok „{krok}”.` |

### `src/ui/copyText.ts` (nowy)

```ts
/** false = schowek niedostępny albo odmowa. Nigdy nie rzuca ani nie odrzuca Promise. */
export function copyText(text: string): Promise<boolean>;
```

### `src/ui/PromptSection.tsx` (nowy)

`PromptSection({ project, repo, snapshot }: { project: Project; repo: RepoRef; snapshot: GithubSnapshot | null })` — sekcja „Kopiuj prompt” (`h3`, `aria-labelledby`), zawsze widoczna w trybie podglądu karty:

- Trzy przyciski: „Architekt”, „Budowniczy” i „Review PR #{N}” (bez numeru: „Review”). Nazwa dostępna: `{tekst przycisku}: kopiuj prompt, {nazwa projektu}`. Zmiana numeru zmienia tylko tekst; element DOM i fokus zostają.
- Prompt powstaje w chwili kliknięcia, z bieżących propsów.
- **Sukces:** komunikat w tej sekcji pokazuje „Skopiowano prompt: {tekst przycisku}.” i czyści się po 4 s. Fokus zostaje na przycisku. Element komunikatu ma `aria-live="polite"`, jest w DOM od początku i nie ma `role="status"`, bo ta rola należy do komunikatu aplikacji.
- **Porażka:** pod przyciskami pojawia się `role="alert"` „Nie udało się skopiować. Zaznacz i skopiuj tekst poniżej.”, pole `textarea` tylko do odczytu z etykietą „Treść promptu” oraz „Zamknij”. Fokus przechodzi do pola, a cały tekst jest zaznaczony. „Zamknij” i Escape chowają blok i oddają fokus klikniętemu przyciskowi. Kolejne udane kopiowanie też chowa blok.
- Przy szybkich kliknięciach wynik pokazuje tylko ostatnie z nich. Odmontowanie sekcji czyści zegar.

### `src/ui/App.tsx`

`PromptSection` stoi w `children` karty, pod `GithubSection`, dla każdego projektu z linkiem do repo na GitHubie, także zakończonego. `snapshot` pochodzi z tego samego wpisu co `GithubSection`. Kopiowanie nie zmienia statusu aplikacji nad tablicą: na telefonie byłby poza ekranem.

### `src/ui/App.css`

Przyciski mają min. 44 px wysokości i zawijają się w karcie 280 px. Pole z promptem mieści się w karcie i ma `font-size` min. 1rem (mniejszy powoduje przybliżenie strony na iPhonie).

### `src/sw.test.ts`

Nowy test kolejki `saveShell`: wizyta z wersją `v1`, której zapis HTML-a jest sztucznie opóźniony, nakłada się na wizytę z `v2`. Po obu w cache jest HTML `v2` i dokładnie jego pliki. `createWorld` może dostać do tego opcjonalne opóźnienie zapisu; `public/sw.js` zostaje bez zmian.

## Pliki

Utwórz:

- `src/domain/prompts.ts`, `src/domain/prompts.test.ts`
- `src/ui/copyText.ts`, `src/ui/copyText.test.ts`
- `src/ui/PromptSection.tsx`, `src/ui/PromptSection.test.tsx`

Zmień:

- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`
- `src/sw.test.ts`

Pozostałe pliki repo bez zmian (w tym `public/sw.js`, `src/ui/ProjectCard.tsx`, `src/ui/GithubSection.tsx`, `src/domain/project.ts`, `src/domain/github.ts`, `src/main.tsx`, `package.json`).

## Ograniczenia

- Bez nowych zależności, bez nowych zapytań do sieci i bez zapisu w `localStorage`. `Project`, cache GitHuba i kopia JSON zostają bez zmian.
- Do promptu trafiają tylko: nazwa, etap i następny krok z karty, adres repo oraz numer PR-a. Notatki z karty zostają w Consolu.
- Istniejące testy zostają bez zmian.
- Poza zakresem: edycja szablonów w aplikacji, własne szablony, podgląd promptu przed skopiowaniem, wybór PR-a z listy, prompty dla projektów bez repo na GitHubie, otwieranie czatu z Consola.

## Kryteria akceptacji

- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier OK, testy zielone, `dist/` zbudowany.
- [ ] Test domeny, `buildPrompt`: pełna treść każdego z 4 wariantów znak w znak; każdy wiersz tabeli notatki; etap z nową linią w środku daje jedną linię; notatki z karty nie występują w żadnym prompcie.
- [ ] Test domeny, `reviewPull`: jeden PR; jeden PR i inny link → numer z danych GitHuba; kilka PR-ów i link do jednego z nich → numer z linku; kilka PR-ów bez linku → `null`; brak danych i link → numer z linku; pusta lista PR-ów i link → `null`; link do innego repo, `/pull/abc` i `/pull/0` → `null`; `/pull/15/files` i inna wielkość liter w repo → `15`.
- [ ] Test `copyText`: sukces → `true` i dokładny tekst w schowku; odmowa, rzucony wyjątek i brak `navigator.clipboard` → `false`.
- [ ] Test `PromptSection`, sukces: każdy przycisk kopiuje swój prompt; status znika po 4 s (sztuczny zegar); drugie kliknięcie w tym czasie liczy 4 s od nowa.
- [ ] Test `PromptSection`, porażka: pole z pełnym promptem, fokus i zaznaczenie całości; „Zamknij” i Escape oddają fokus klikniętemu przyciskowi; późny wynik pierwszego kliknięcia nie nadpisuje wyniku drugiego.
- [ ] Test `App`: projekt z repo ma trzy przyciski, projekt bez repo nie ma sekcji; po pobraniu danych z jednym PR-em przycisk zmienia się na „Review PR #N” i zachowuje fokus; w trybie edycji sekcja jest ukryta; `consol.projects.v1` bez zmian po kopiowaniu.
- [ ] Test service workera: nowy test jest zielony, a po chwilowej zamianie `lastWrite.then(() => writeShell(response))` na `writeShell(response)` w `saveShell` czerwony (wynik w raporcie; zmiana wycofana).
- [ ] `npm run dev` w Chromium (opis w raporcie): wklejony tekst zgadza się z kartą; zablokowane prawo do schowka → pole z zaznaczonym tekstem; całość klawiaturą z widocznym fokusem; 360 px i 1280 px bez poziomego przewijania.
- [ ] CI zielone (oba joby) na SHA z raportu; zmienione tylko pliki z sekcji „Pliki”.

## Review Focus

- „Skopiowano” pojawia się tylko, gdy tekst naprawdę trafił do schowka.
- Żaden tekst z API GitHuba nie trafia do promptu, a adresy powstają ze sprawdzonych części.
- `writeText` rusza w tym samym zadaniu co kliknięcie.
- Fokus nigdy nie spada na `<body>`: po porażce, po zamknięciu pola i po odświeżeniu danych GitHuba.
