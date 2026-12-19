# T01 — Szkielet, CI i tablica kart projektów

## Status

done · zmergowane w PR #2 (2026-12-20) · zaakceptowane przez Dawida 2026-12-20 · plan: [`T01-scaffold-cards.plan.md`](T01-scaffold-cards.plan.md)

## Cel

Repo zawiera działającą aplikację Consol (Vite 7 + React + TypeScript strict) z testami, lintem, formatowaniem i CI na Ubuntu i Windows, a ekran główny pokazuje tablicę kart projektów z realnych danych startowych (Learnter, Ideas, Menu, Capital, Consol), ułożonych według statusu. Tylko odczyt: bez zapisu i edycji.

## Kontekst

- Zakres, stack, architektura, model danych, wygląd, przypadki brzegowe: `PLAN.md` (D3, D5, D8).
- Środowisko i zasady jakości: `AGENTS.md` → „Środowisko Budowniczego”, „Zasady jakości”.
- Wzorzec sprawdzonej konfiguracji (te same wersje i obejście `.node`): repo [KokkerStar/Ideas](https://github.com/KokkerStar/Ideas) na `main` — `package.json` (`overrides`, `engines`, skrypty), `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `.prettierrc`, `.github/workflows/ci.yml` (joby `checks` i `windows`). Kopiuj tylko to, co wymienia ta specyfikacja (bez PWA i Pages).
- Komendy poniżej w składni PowerShell 5.1.

## Kroki

Szczegóły kroków, komendy i treść testów: [`T01-scaffold-cards.plan.md`](T01-scaffold-cards.plan.md). Kolejność:

1. **Node.** `fnm install 26`, potem `fnm use 26`. Gotowe, gdy `node -v` → `v26.x.x`.
2. **Końce linii.** `git config core.autocrlf false` (`.gitattributes` jest w repo). Gotowe, gdy `git config core.autocrlf` → `false`.
3. **Szablon.** Poza repo: `npm create vite@7 consol-tmp -- --template react-ts`; przenieś pliki do repo i dostosuj wg „Pliki” i „Ograniczenia”. Gotowe, gdy `npm install` przechodzi, a `Get-ChildItem node_modules -Recurse -Filter *.node` nic nie zwraca.
4. **Domena (TDD).** Testy z „Kryteriów” dla `project.ts` i `seedProjects.ts` najpierw czerwone, potem zielone.
5. **UI (TDD).** Testy `ProjectCard` i `App` najpierw czerwone, potem zielone; style wg `PLAN.md` → „Wygląd”.
6. **Checki i PR.** `npm run check` zielone; gałąź `t01-scaffold-cards`, PR z szablonu. Gotowe, gdy CI jest zielone na SHA z raportu.

## Kontrakty

`src/domain/project.ts`:

```ts
export type ProjectStatus = 'active' | 'almostDone' | 'done' | 'idea';
export type ProjectLinks = { repo: string | null; pr: string | null; deploy: string | null };
export type ProjectChange = { date: string; text: string }; // date: 'YYYY-MM-DD'
export type Project = {
  id: string;
  name: string;
  status: ProjectStatus;
  stage: string;
  nextStep: string;
  recentChanges: ProjectChange[];
  links: ProjectLinks;
  notes: string;
  updatedAt: number;
};

/** Kolejność statusów na tablicy. */
export const STATUS_ORDER: readonly ProjectStatus[] = ['active', 'almostDone', 'idea', 'done'];

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'aktywny',
  almostDone: 'prawie gotowy',
  done: 'zakończony',
  idea: 'pomysł',
};

/** Nowa tablica (wejście bez zmian): wg STATUS_ORDER, w grupie wg name (localeCompare 'pl', sensitivity 'base'). */
export function sortProjects(projects: readonly Project[]): Project[];

/** Do `limit` wpisów, najnowsza data pierwsza; przy równej dacie kolejność z wejścia. */
export function latestChanges(project: Project, limit?: number): ProjectChange[]; // limit domyślnie 3

/** Zwraca adres, gdy to poprawny URL ze schematem https:, w przeciwnym razie null. */
export function safeHttpsUrl(value: string | null): string | null;
```

`src/domain/seedProjects.ts` eksportuje `export const seedProjects: readonly Project[]` z dokładnie tymi danymi (`notes: ''`, `updatedAt: Date.UTC(2026, 11, 19)`, `links.pr: null` we wszystkich, zmiany w podanej kolejności):

| id | name | status | stage | nextStep | recentChanges (date: text) | repo | deploy |
| -- | ---- | ------ | ----- | -------- | -------------------------- | ---- | ------ |
| `learnter` | Learnter | `done` | Etap 1 zamknięty (T01–T28) | Przy powrocie: nowa specyfikacja w repo Learnter | 2026-12-19: T28 — szybka notatka do powtórki · 2026-12-19: T27 — zmiana nazwy repo i adresu | `https://github.com/KokkerStar/Learnter` | `https://kokkerstar.github.io/Learnter/` |
| `ideas` | Ideas | `done` | Etap 1 zamknięty (T01–T16) | Przy powrocie: nowa specyfikacja; synchronizacja odłożona | 2026-12-19: T16 — status „W trakcie” · 2026-12-19: T15 — ręczna kolejność kart | `https://github.com/KokkerStar/Ideas` | `https://kokkerstar.github.io/Ideas/` |
| `menu` | Menu | `almostDone` | T26 — odejmowanie zapasów | Specyfikacja i wdrożenie T26, potem T27 (ilości na karcie) | 2026-12-19: T25 — przyciski „Edytuj” i „Usuń” obok nazwy · 2026-12-19: T24 — pasek ikon w nagłówku | `https://github.com/KokkerStar/Menu` | `https://kokkerstar.github.io/Menu/` |
| `capital` | Kapitał i budżet | `active` | Etap 1 — T07 pulpit kapitału | Budowniczy: T07 (wykres, suma, legenda %) | 2026-12-19: T06 — wyceny i historia pozycji · 2026-12-19: T02 — PWA i GitHub Pages | `https://github.com/KokkerStar/Capital` | `https://kokkerstar.github.io/Capital/` |
| `consol` | Consol | `active` | T01 — szkielet i tablica kart | Akceptacja AGENTS.md, PLAN.md i T01 | 2026-12-19: Plan i specyfikacja T01 | `https://github.com/KokkerStar/Consol` | `null` |

UI:

- `src/ui/App.tsx`: `export function App(props: { projects: readonly Project[] }): JSX.Element` — `<header>` z `<h1>Consol</h1>` i podtytułem „Panel kontroli projektów”, pod nim `<main>` z listą `<ul>` kart w kolejności `sortProjects`. `src/main.tsx` renderuje `<App projects={seedProjects} />`.
- `src/ui/ProjectCard.tsx`: `export function ProjectCard(props: { project: Project }): JSX.Element` — `<article>` z nazwą dostępną z nagłówka `<h2>` (nazwa projektu), plakietka statusu z tekstem `STATUS_LABELS[status]`, lista opisów `<dl>`: „Etap”, „Następny krok” (pusty tekst → „—”), sekcja „Ostatnie zmiany”: `latestChanges(project)` jako lista z `<time dateTime="YYYY-MM-DD">` (brak wpisów → „—”), odnośniki „Repo”, „PR”, „Wdrożenie” tylko dla linków, dla których `safeHttpsUrl` zwraca adres; każdy z `target="_blank"` i `rel="noopener noreferrer"`.

## Pliki

Utwórz:

- `.nvmrc` (`26`), `.gitignore` (m.in. `node_modules/`, `dist/`, `*.local`, `.env*`), `.prettierrc` (jak w Ideas)
- `package.json`, `package-lock.json`
- `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`
- `vite.config.ts` (konfiguracja Vitest w tym pliku, `base: './'`), `eslint.config.js`
- `index.html` — `lang="pl"`, `<title>Consol</title>`, meta viewport
- `src/main.tsx`
- `src/domain/project.ts`, `src/domain/project.test.ts`
- `src/domain/seedProjects.ts`, `src/domain/seedProjects.test.ts`
- `src/storage/index.ts`, `src/app/index.ts` — puste moduły (`export {};`)
- `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`
- `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`
- `.github/workflows/ci.yml`

Pozostałe pliki repo (`.gitattributes`, `AGENTS.md`, `CLAUDE.md`, `PLAN.md`, `README.md`, `.claude/`, `docs/`, `.github/pull_request_template.md`) zostają bez zmian.

## Ograniczenia

- Wersje jak w Ideas: `vite` `^7`, `typescript` `~6.0`, `vitest` zgodny z Vite 7, `@vitejs/plugin-react` zgodny z Vite 7; `"overrides": { "rollup": "npm:@rollup/wasm-node@^4" }`, `"engines": { "node": ">=26" }`.
- Runtime: tylko `react`, `react-dom`. Dev: tylko to, czego wymagają skrypty i testy (Vite, TS, Vitest, ESLint + `typescript-eslint` + pluginy React z szablonu, Prettier, `jsdom`, `@testing-library/react`, `@testing-library/dom`, `@testing-library/user-event`, `@types/*`). Zero plików `*.node` w `node_modules`.
- `tsconfig`: `"strict": true`, `"noUncheckedIndexedAccess": true`.
- Skrypty: `dev`, `build` (`tsc -b && vite build`), `preview`, `test` (`vitest run`), `lint` (`eslint . --max-warnings 0`), `typecheck` (`tsc -b`), `format:check` (`prettier --check src`), `check` (wszystkie powyższe checki po kolei, jak w Ideas).
- CI jak w Ideas: wyzwalacz `pull_request` do `main`, `permissions: contents: read`, akcje przypięte do SHA z komentarzem wersji; job `checks` (Ubuntu: `npm ci` → typecheck → lint → format → test → build) i job `windows` (`npm ci` → brak `*.node` → test → build).
- `src/domain/` bez importów React i bez `Date.now()`. Komponenty bez `dangerouslySetInnerHTML`.
- Demo licznika, logotypy, `src/assets/` i style szablonu usunięte. Styl wg `PLAN.md` → „Wygląd”, kolory przez CSS custom properties.

## Kryteria akceptacji

- [ ] `node -v` → `v26.x.x` (wynik w raporcie).
- [ ] `git ls-files --eol` → każdy plik tekstowy ma `i/lf`.
- [ ] `npm ci` bez błędów; `Get-ChildItem node_modules -Recurse -Filter *.node` → brak wyników.
- [ ] `npm run check` → typecheck 0 błędów, lint 0 błędów i 0 ostrzeżeń, Prettier „All matched files use Prettier code style!”, testy zielone, `dist/` zbudowany.
- [ ] Test `sortProjects`: wejście `[done „Beta”, idea „Alfa”, active „Zeta”, almostDone „Omega”, active „ćma”, active „Cebula”]` → nazwy `Cebula, ćma, Zeta, Omega, Alfa, Beta`; tablica wejściowa niezmieniona.
- [ ] Test `latestChanges`: 4 wpisy z datami `2026-12-01`, `2026-12-03`, `2026-12-02`, `2026-12-03` → 3 wpisy: oba `2026-12-03` (w kolejności wejścia), potem `2026-12-02`; projekt bez wpisów → `[]`.
- [ ] Test `safeHttpsUrl`: `'https://github.com/KokkerStar/Menu'` → ten sam adres; `'http://example.com'`, `'javascript:alert(1)'`, `'nie-url'`, `''`, `null` → `null`.
- [ ] Test `seedProjects`: 5 projektów; `id` unikalne i pasują do `/^[a-z0-9-]+$/`; statusy zgodne z tabelą w „Kontraktach”; każdy niepusty link przechodzi `safeHttpsUrl`.
- [ ] Test `ProjectCard` (jsdom): nagłówek z nazwą; tekst plakietki „prawie gotowy” dla `almostDone`; przy 4 zmianach widać tylko 3 najnowsze; pusty `stage` → „—”; link „Repo” ma `href`, `target="_blank"`, `rel="noopener noreferrer"`; `deploy: null` i `pr: 'http://x'` → brak odnośników „Wdrożenie” i „PR”.
- [ ] Test `App` (jsdom): `<h1>` „Consol”; nagłówki `<h2>` dla `seedProjects` w kolejności `Consol, Kapitał i budżet, Menu, Ideas, Learnter`.
- [ ] `npm run dev`: 5 kart; przy szerokości 360 px brak poziomego przewijania, na desktopie co najmniej 3 kolumny; Tab przechodzi po odnośnikach z widocznym fokusem (zrzut albo opis w raporcie).
- [ ] CI zielone (oba joby) na SHA z raportu; PR zawiera raport z szablonu.

## Review Focus

- `package-lock.json` bez `rolldown`, `lightningcss` i `@rollup/rollup-*` z binariami natywnymi.
- Dane startowe zgodne 1:1 z tabelą; teksty z polskimi znakami zapisane w UTF-8.
- Odnośniki: tylko `https:`, `rel="noopener noreferrer"`; status czytelny bez koloru.
- Brak pozostałości szablonu Vite; `ci.yml` z minimalnymi uprawnieniami i akcjami przypiętymi do SHA.
