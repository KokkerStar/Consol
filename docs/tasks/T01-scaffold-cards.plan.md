# T01 — Szkielet, CI i tablica kart: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 4–5, `frontend-design` w zadaniu 5. Testy poniżej Architekt uruchomił na wzorcowej implementacji (18 zielonych, Prettier OK); kopiuj je bez zmian.

**Cel:** działająca aplikacja Consol z CI (Ubuntu + Windows) i tablicą 5 kart z danych startowych, tylko do odczytu.

**Architektura:** `src/domain/project.ts` (typy, etykiety, sortowanie, `latestChanges`, `safeHttpsUrl`) i `src/domain/seedProjects.ts`; `src/ui/App.tsx` układa karty `src/ui/ProjectCard.tsx`; `src/main.tsx` podaje `seedProjects` do `App`. `storage/` i `app/` puste do T02.

**Stack:** Node 26 (`fnm`), Vite 7 + `@rollup/wasm-node`, React 19, TypeScript ~6.0, Vitest 5 + RTL w `jsdom`, ESLint 10 + `typescript-eslint` 8, Prettier 3.

**Spec:** [`docs/tasks/T01-scaffold-cards.md`](T01-scaffold-cards.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`.
- LF we wszystkich plikach tekstowych; pliki tworzy edytor albo `Set-Content -Encoding utf8` (nigdy `>`).
- Runtime: tylko `react`, `react-dom`. `"overrides": { "rollup": "npm:@rollup/wasm-node@^4" }`; zero `*.node` w `node_modules`.
- `tsconfig`: `"strict": true`, `"noUncheckedIndexedAccess": true`.
- `src/domain/` bez importów React i bez `Date.now()`; komponenty bez `dangerouslySetInnerHTML`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji.

## Review Focus

1. **Natywne binaria przez zależność przechodnią** (`rolldown`, `lightningcss`, `@rollup/rollup-*`) → zadanie 2, krok 4.
2. **CRLF albo UTF-16 w nowych plikach** (polskie znaki w `seedProjects.ts`) → zadanie 1, krok 2 i zadanie 7, krok 1: `git ls-files --eol`; teksty w UI bez „krzaczków”.
3. **Testy komponentów w środowisku `node` albo bez sprzątania** → zadanie 5: `// @vitest-environment jsdom` i `afterEach(cleanup)` są w testach.
4. **Niebezpieczny `href`** (adres `http:` albo `javascript:` w danych) → zadanie 4: `safeHttpsUrl` i test `ProjectCard` „renders only safe links”.
5. **Pozioma belka przy 360 px** (długie nazwy, stałe szerokości) → zadanie 6, krok 3.

---

### Zadanie 1: Node, gałąź, końce linii

**Pliki:** brak (konfiguracja lokalna).

- [ ] **Krok 1:** `fnm install 26`, potem `fnm use 26`. Oczekiwane: `node -v` → `v26.x.x`. Zanotuj do raportu.
- [ ] **Krok 2:** `git switch main`; `git pull`; `git switch -c t01-scaffold-cards`; `git config core.autocrlf false`. Oczekiwane: `git config core.autocrlf` → `false`.

### Zadanie 2: Szablon i zależności

**Pliki:** utwórz `.nvmrc`, `.gitignore`, `.prettierrc`, `package.json`, `package-lock.json`, `index.html`.

- [ ] **Krok 1:** Poza repo (np. `cd $env:TEMP`): `npm create vite@7 consol-tmp -- --template react-ts`. Skopiuj do repo: `index.html`, `package.json`, `tsconfig*.json`, `vite.config.ts`, `eslint.config.js`, `.gitignore`, `src/main.tsx`. Reszty szablonu (`src/App.*`, `src/index.css`, `src/assets/`, `public/`, `README.md`) nie kopiuj.
- [ ] **Krok 2:** `Set-Content -Encoding ascii .nvmrc '26'`. `package.json`: `"name": "consol"`, `"engines": { "node": ">=26" }`, `"overrides": { "rollup": "npm:@rollup/wasm-node@^4" }`, skrypty jak w repo Ideas (`dev`, `build`, `preview`, `test`, `lint`, `typecheck`, `format:check`, `check`). `index.html`: `lang="pl"`, `<title>Consol</title>`, viewport zostaje, link do favicony usunięty. `.gitignore`: `node_modules`, `dist`, `*.local`, `.env*`. `.prettierrc` jak w Ideas.
- [ ] **Krok 3:** `npm install -D vite@^7.3 @vitejs/plugin-react@^5.2 vitest@^5 typescript@~6.0 jsdom @testing-library/react @testing-library/dom @testing-library/user-event prettier`; reszta dev-zależności zostaje z szablonu. Potem `Remove-Item -Recurse -Force node_modules`; `npm ci`. Oczekiwane: `npm ci` bez błędów.
- [ ] **Krok 4:** `Get-ChildItem node_modules -Recurse -Filter *.node` → brak wyników; `Select-String -Path package-lock.json -Pattern 'rolldown|lightningcss|@rollup/rollup-'` → brak wyników. Inaczej: zatrzymaj się i opisz w raporcie, którą paczkę to ciągnie.

### Zadanie 3: Konfiguracja TS, ESLint, Vite

**Pliki:** `tsconfig.json`, `tsconfig.app.json`, `tsconfig.node.json`, `eslint.config.js`, `vite.config.ts`.

- [ ] **Krok 1:** `tsconfig.app.json` i `tsconfig.node.json`: dodaj `"noUncheckedIndexedAccess": true` (`strict` jest z szablonu).
- [ ] **Krok 2:** `vite.config.ts`:

```ts
import react from '@vitejs/plugin-react';
import { defineConfig } from 'vitest/config';

export default defineConfig({
  base: './',
  plugins: [react()],
  test: { include: ['src/**/*.test.ts', 'src/**/*.test.tsx'] },
});
```

- [ ] **Krok 3:** `eslint.config.js` z szablonu bez zmian (`globalIgnores(['dist'])`). Lint i typecheck sprawdzisz po zadaniu 5.

### Zadanie 4: Domena (TDD)

**Pliki:** utwórz `src/domain/project.ts`, `src/domain/project.test.ts`, `src/domain/seedProjects.ts`, `src/domain/seedProjects.test.ts`, `src/storage/index.ts`, `src/app/index.ts`.

**Interfejsy:**
- Produkuje: typy i funkcje z „Kontraktów” specyfikacji (`Project`, `ProjectStatus`, `STATUS_ORDER`, `STATUS_LABELS`, `sortProjects`, `latestChanges`, `safeHttpsUrl`) oraz `seedProjects`. T02 będzie z nich korzystać bez zmian.

- [ ] **Krok 1:** `src/storage/index.ts` i `src/app/index.ts`: tylko `export {};`.
- [ ] **Krok 2: testy czerwone** — `src/domain/project.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import {
  latestChanges,
  safeHttpsUrl,
  sortProjects,
  STATUS_LABELS,
  type Project,
  type ProjectStatus,
} from './project';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p',
    name: 'Projekt',
    status: 'active',
    stage: '',
    nextStep: '',
    recentChanges: [],
    links: { repo: null, pr: null, deploy: null },
    notes: '',
    updatedAt: 0,
    ...overrides,
  };
}

describe('STATUS_LABELS', () => {
  it('has a Polish label for every status', () => {
    expect(STATUS_LABELS).toEqual({
      active: 'aktywny',
      almostDone: 'prawie gotowy',
      done: 'zakończony',
      idea: 'pomysł',
    });
  });
});

describe('sortProjects', () => {
  it('orders by status, then by Polish name, without mutating input', () => {
    const rows: [ProjectStatus, string][] = [
      ['done', 'Beta'],
      ['idea', 'Alfa'],
      ['active', 'Zeta'],
      ['almostDone', 'Omega'],
      ['active', 'ćma'],
      ['active', 'Cebula'],
    ];
    const input = rows.map(([status, name], i) => makeProject({ id: `p${i}`, status, name }));
    const before = input.map((p) => p.name);

    expect(sortProjects(input).map((p) => p.name)).toEqual([
      'Cebula',
      'ćma',
      'Zeta',
      'Omega',
      'Alfa',
      'Beta',
    ]);
    expect(input.map((p) => p.name)).toEqual(before);
  });
});

describe('latestChanges', () => {
  it('returns up to 3 newest changes, keeping input order on equal dates', () => {
    const project = makeProject({
      recentChanges: [
        { date: '2026-12-01', text: 'a' },
        { date: '2026-12-03', text: 'b' },
        { date: '2026-12-02', text: 'c' },
        { date: '2026-12-03', text: 'd' },
      ],
    });
    expect(latestChanges(project).map((c) => c.text)).toEqual(['b', 'd', 'c']);
  });

  it('returns an empty list when there are no changes', () => {
    expect(latestChanges(makeProject())).toEqual([]);
  });
});

describe('safeHttpsUrl', () => {
  it('keeps a valid https URL', () => {
    expect(safeHttpsUrl('https://github.com/KokkerStar/Menu')).toBe(
      'https://github.com/KokkerStar/Menu',
    );
  });

  it.each(['http://example.com', 'javascript:alert(1)', 'nie-url', '', null])(
    'rejects %s',
    (value) => {
      expect(safeHttpsUrl(value)).toBeNull();
    },
  );
});
```

`src/domain/seedProjects.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { safeHttpsUrl } from './project';
import { seedProjects } from './seedProjects';

describe('seedProjects', () => {
  it('contains the five tracked projects with their statuses', () => {
    expect(seedProjects.map((p) => [p.id, p.status])).toEqual([
      ['learnter', 'done'],
      ['ideas', 'done'],
      ['menu', 'almostDone'],
      ['capital', 'active'],
      ['consol', 'active'],
    ]);
  });

  it('has unique slug ids', () => {
    const ids = seedProjects.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('has only safe https links', () => {
    for (const { links } of seedProjects) {
      for (const url of [links.repo, links.pr, links.deploy]) {
        if (url !== null) expect(safeHttpsUrl(url)).toBe(url);
      }
    }
  });
});
```

`npm test`. Oczekiwane: FAIL (brak modułów `./project`, `./seedProjects`).
- [ ] **Krok 3:** `src/domain/project.ts` — typy i stałe dokładnie z „Kontraktów”. `sortProjects`: kopia tablicy, `sort` po indeksie w `STATUS_ORDER`, potem `a.name.localeCompare(b.name, 'pl', { sensitivity: 'base' })`. `latestChanges`: kopia, stabilny `sort` po `date` malejąco (porównanie napisów `YYYY-MM-DD`), `slice(0, limit)`. `safeHttpsUrl`: pusty/`null` → `null`; `new URL(value)` w `try`; zwraca `value`, gdy `protocol === 'https:'`.
- [ ] **Krok 4:** `src/domain/seedProjects.ts` — `export const seedProjects: readonly Project[]` z tabeli w „Kontraktach” specyfikacji, w kolejności tabeli; teksty 1:1 (polskie znaki, półpauza „—”, cudzysłowy „ ”).
- [ ] **Krok 5:** `npm test`. Oczekiwane: testy domeny zielone (13).

### Zadanie 5: Karty i App (TDD)

**Pliki:** utwórz `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`, `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`; zmień `src/main.tsx`.

**Interfejsy:**
- Konsumuje: `Project`, `STATUS_LABELS`, `sortProjects`, `latestChanges`, `safeHttpsUrl`, `seedProjects`.
- Produkuje: `export function App(props: { projects: readonly Project[] })`, `export function ProjectCard(props: { project: Project })` (eksporty nazwane).

- [ ] **Krok 1: testy czerwone** — `src/ui/ProjectCard.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Project } from '../domain/project';
import { ProjectCard } from './ProjectCard';

afterEach(cleanup);

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'menu',
    name: 'Menu',
    status: 'almostDone',
    stage: 'T26 — odejmowanie zapasów',
    nextStep: 'Wdrożenie T26',
    recentChanges: [{ date: '2026-12-19', text: 'T25 gotowe' }],
    links: { repo: 'https://github.com/KokkerStar/Menu', pr: null, deploy: null },
    notes: '',
    updatedAt: 0,
    ...overrides,
  };
}

describe('ProjectCard', () => {
  it('shows name, status label, stage and next step', () => {
    render(<ProjectCard project={makeProject()} />);
    expect(screen.getByRole('heading', { level: 2, name: 'Menu' })).toBeDefined();
    expect(screen.getByText('prawie gotowy')).toBeDefined();
    expect(screen.getByText('T26 — odejmowanie zapasów')).toBeDefined();
    expect(screen.getByText('Wdrożenie T26')).toBeDefined();
  });

  it('shows only the 3 newest changes', () => {
    const recentChanges = [
      { date: '2026-12-01', text: 'najstarsza' },
      { date: '2026-12-02', text: 'druga' },
      { date: '2026-12-03', text: 'trzecia' },
      { date: '2026-12-04', text: 'najnowsza' },
    ];
    render(<ProjectCard project={makeProject({ recentChanges })} />);
    expect(screen.getByText('najnowsza')).toBeDefined();
    expect(screen.getByText('druga')).toBeDefined();
    expect(screen.queryByText('najstarsza')).toBeNull();
  });

  it('shows a dash for an empty stage', () => {
    render(<ProjectCard project={makeProject({ stage: '' })} />);
    expect(screen.getByText('—')).toBeDefined();
  });

  it('renders only safe links, opening in a new tab', () => {
    const links = { repo: 'https://github.com/KokkerStar/Menu', pr: 'http://x', deploy: null };
    render(<ProjectCard project={makeProject({ links })} />);
    const repo = screen.getByRole('link', { name: 'Repo' });
    expect(repo.getAttribute('href')).toBe('https://github.com/KokkerStar/Menu');
    expect(repo.getAttribute('target')).toBe('_blank');
    expect(repo.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'PR' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Wdrożenie' })).toBeNull();
  });
});
```

`src/ui/App.test.tsx`:

```tsx
// @vitest-environment jsdom
import { render, screen } from '@testing-library/react';
import { describe, expect, it } from 'vitest';
import { seedProjects } from '../domain/seedProjects';
import { App } from './App';

describe('App', () => {
  it('renders the title and one card per project in board order', () => {
    render(<App projects={seedProjects} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Consol' })).toBeDefined();
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(names).toEqual(['Consol', 'Kapitał i budżet', 'Menu', 'Ideas', 'Learnter']);
  });
});
```

`npm test`. Oczekiwane: FAIL (brak `./ProjectCard`, `./App`).
- [ ] **Krok 2:** `ProjectCard.tsx`: `<article aria-labelledby>` → `<h2 id>` z nazwą; `<span className={`status status--${status}`}>` z `STATUS_LABELS`; `<dl>` z parami „Etap” / „Następny krok” (pusty tekst → „—”); `<h3>Ostatnie zmiany</h3>` i `<ul>` z `latestChanges` (`<time dateTime={date}>{date}</time>` + tekst; brak wpisów → `<p>—</p>`); odnośniki „Repo”, „PR”, „Wdrożenie” tylko gdy `safeHttpsUrl` zwraca adres, z `target="_blank"` i `rel="noopener noreferrer"`. Nagłówki `<h2>` występują tylko jako nazwy projektów.
- [ ] **Krok 3:** `App.tsx`: `<header>` z `<h1>Consol</h1>` i `<p>Panel kontroli projektów</p>`, `<main>` z `<ul className="board">` i `<li>` z `ProjectCard` dla `sortProjects(projects)`; importuje `./App.css`. `main.tsx`: `createRoot(...).render(<StrictMode><App projects={seedProjects} /></StrictMode>)`, bez `index.css`.
- [ ] **Krok 4:** `npm test`. Oczekiwane: `Tests  18 passed (18)`.
- [ ] **Krok 5:** `App.css` wg `PLAN.md` → „Wygląd”: zmienne kolorów w `:root` (tło, karta, tekst, tekst pomocniczy, akcent fokusu, 4 kolory plakietek statusu z kontrastem tekstu ≥ 4.5:1); `.board` jako `display: grid; grid-template-columns: repeat(auto-fill, minmax(min(100%, 280px), 1fr))`, bez punktorów listy; `overflow-wrap: anywhere` w karcie; widoczny `:focus-visible` na odnośnikach.
- [ ] **Krok 6:** `npx prettier --write src`; potem `npm run check`. Oczekiwane: każdy etap bez błędów i ostrzeżeń, `dist/` zbudowany.
- [ ] **Krok 7:** `git add -A`; `git commit -m "Add Consol scaffold with project cards board"`.

### Zadanie 6: Podgląd

**Pliki:** brak nowych.

- [ ] **Krok 1:** `npm run dev`, otwórz adres z konsoli. Oczekiwane: nagłówek „Consol” i 5 kart w kolejności Consol, Kapitał i budżet, Menu, Ideas, Learnter.
- [ ] **Krok 2:** Desktop (≥ 1024 px): co najmniej 3 kolumny. Tab przechodzi po odnośnikach, fokus widoczny.
- [ ] **Krok 3:** Szerokość 360 px w narzędziach deweloperskich: 1 kolumna, brak poziomego przewijania. Opisz wynik (albo zrzut) w raporcie.

### Zadanie 7: CI i PR

**Pliki:** utwórz `.github/workflows/ci.yml`.

- [ ] **Krok 1:** Skopiuj `ci.yml` z repo Ideas (`main`) 1:1: joby `checks` i `windows`, akcje przypięte do SHA, `permissions: contents: read`, wyzwalacz `pull_request` do `main`. `git ls-files --eol` → każdy plik `i/lf`.
- [ ] **Krok 2:** Commit, `git push -u origin t01-scaffold-cards`, PR do `main` z szablonu `.github/pull_request_template.md`.
- [ ] **Krok 3:** Oczekiwane: oba joby CI zielone. Uzupełnij raport (każde kryterium specyfikacji: ✅/❌ + dowód) i pakiet przekazania z SHA, na którym CI jest zielone.
