# T02 — Zapis lokalny i edycja karty: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 2–4, `frontend-design`, `vercel-react-best-practices` i `web-design-guidelines` w zadaniu 5. Testy poniżej Architekt uruchomił na wzorcowej implementacji (68 zielonych, typecheck, lint, Prettier i build OK); kopiuj je bez zmian. Wzorcowej implementacji nie ma w repo: kod produkcyjny piszesz Ty.

**Cel:** dane w `localStorage` (pierwsze uruchomienie zapisuje dane startowe), edycja karty w miejscu, uszkodzony zapis kończy się komunikatem bez nadpisania.

**Architektura:** `domain/projectEdit.ts` (edycja i walidacja formularza) i `domain/parseProjects.ts` (walidacja zapisu) → `storage/projectRepository.ts` (koperta JSON w `localStorage`) → `app/projectService.ts` (stan, subskrypcja, `updateProject`) → `ui/App.tsx` (`useSyncExternalStore`), `ui/ProjectCard.tsx` (widok + przełącznik edycji), `ui/ProjectEditForm.tsx`. `main.tsx` składa warstwy.

**Stack:** bez zmian względem T01; bez nowych zależności.

**Spec:** [`docs/tasks/T02-storage-edit.md`](T02-storage-edit.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji; `package.json` i `package-lock.json` bez zmian.
- `domain` bez Reacta, storage i `Date.now()`; `storage` importuje z domeny tylko typ `Project`; `ui` nie importuje `storage` poza testami; `window.localStorage` tylko w `main.tsx`.
- Testy `*.test.tsx`: `// @vitest-environment jsdom` i `afterEach(cleanup)`.

## Review Focus

1. **Nadpisanie uszkodzonego zapisu** (`save` w ścieżce `error`) → zadanie 4, test „shows error and keeps storage untouched”.
2. **Niestabilny `getState`** (nowy obiekt przy każdym wywołaniu → pętla renderowania) → zadanie 4, test „updates state and storage and notifies once” (`toBe(before)`).
3. **Link spoza `https:`** przez formularz albo zapis → zadania 2 i 3.
4. **Fokus** po otwarciu, zamknięciu i błędzie walidacji → zadanie 5. Wskazówka: powrót fokusu na „Edytuj” w `useEffect` po zmianie `editing` (flaga w `useRef` ustawiana w `onDone`); fokus na pierwszym błędnym polu przez `document.getElementById` w obsłudze `submit`. Reguła `react-hooks/refs` zabrania czytania i pisania `ref.current` w trakcie renderu.
5. **Pozioma belka przy 360 px** w formularzu (szerokie pola, przyciski obok siebie) → zadanie 6, krok 2.

---

### Zadanie 1: Gałąź

**Pliki:** brak.

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t02-storage-edit`. Oczekiwane: `git branch --show-current` → `t02-storage-edit`, `npm ci` bez błędów, `npm test` → 18 zielonych.

### Zadanie 2: Domena — `LIMITS`, `projectEdit.ts`, `parseProjects.ts` (TDD)

**Pliki:** zmień `src/domain/project.ts`; utwórz `src/domain/projectEdit.ts`, `src/domain/projectEdit.test.ts`, `src/domain/parseProjects.ts`, `src/domain/parseProjects.test.ts`.

**Interfejsy:** produkuje `LIMITS`, `ProjectEditInput`, `EditField`, `EditError`, `EditErrors`, `EditResult`, `toEditInput`, `applyProjectEdit`, `formatLocalDate`, `parseProjects` z „Kontraktów” specyfikacji.

- [ ] **Krok 1:** `LIMITS` w `src/domain/project.ts` (dokładnie jak w specyfikacji, nad `STATUS_ORDER`).
- [ ] **Krok 2: testy czerwone** — `src/domain/projectEdit.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import type { Project } from './project';
import {
  applyProjectEdit,
  formatLocalDate,
  toEditInput,
  type ProjectEditInput,
} from './projectEdit';

const ctx = { now: 1000, today: '2026-12-20' };

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'menu',
    name: 'Menu',
    status: 'almostDone',
    stage: 'T26',
    nextStep: 'Wdrożenie T26',
    recentChanges: [{ date: '2026-12-19', text: 'T25 gotowe' }],
    links: { repo: 'https://github.com/KokkerStar/Menu', pr: null, deploy: null },
    notes: '',
    updatedAt: 0,
    ...overrides,
  };
}

function makeInput(overrides: Partial<ProjectEditInput> = {}): ProjectEditInput {
  return { ...toEditInput(makeProject()), ...overrides };
}

describe('applyProjectEdit', () => {
  it('trims texts, maps empty links to null, prepends the new change', () => {
    const project = makeProject();
    const before = structuredClone(project);
    const result = applyProjectEdit(
      project,
      makeInput({
        status: 'active',
        stage: '  T27 — ilości  ',
        notes: ' notatka ',
        links: { repo: '', pr: ' https://github.com/KokkerStar/Menu/pull/9 ', deploy: '' },
        newChange: '  T02 gotowe ',
      }),
      ctx,
    );
    expect(result).toEqual({
      ok: true,
      project: {
        ...before,
        status: 'active',
        stage: 'T27 — ilości',
        notes: 'notatka',
        links: { repo: null, pr: 'https://github.com/KokkerStar/Menu/pull/9', deploy: null },
        recentChanges: [
          { date: '2026-12-20', text: 'T02 gotowe' },
          { date: '2026-12-19', text: 'T25 gotowe' },
        ],
        updatedAt: 1000,
      },
    });
    expect(project).toEqual(before);
  });

  it('keeps recent changes when the new change is blank', () => {
    const project = makeProject();
    const result = applyProjectEdit(project, makeInput({ newChange: '   ' }), ctx);
    expect(result.ok && result.project.recentChanges).toEqual(project.recentChanges);
  });

  it('keeps at most 10 changes, dropping the oldest', () => {
    const recentChanges = Array.from({ length: 10 }, (_, i) => ({
      date: '2026-12-01',
      text: `wpis ${i}`,
    }));
    const result = applyProjectEdit(
      makeProject({ recentChanges }),
      makeInput({ newChange: 'nowy' }),
      ctx,
    );
    if (!result.ok) throw new Error('expected ok');
    expect(result.project.recentChanges).toHaveLength(10);
    expect(result.project.recentChanges[0]).toEqual({ date: '2026-12-20', text: 'nowy' });
    expect(result.project.recentChanges.map((c) => c.text)).not.toContain('wpis 9');
  });

  it('enforces length limits after trimming', () => {
    expect(applyProjectEdit(makeProject(), makeInput({ stage: 'a'.repeat(120) }), ctx).ok).toBe(
      true,
    );
    expect(applyProjectEdit(makeProject(), makeInput({ stage: 'a'.repeat(121) }), ctx)).toEqual({
      ok: false,
      errors: { stage: 'tooLong' },
    });
    expect(applyProjectEdit(makeProject(), makeInput({ notes: 'a'.repeat(2001) }), ctx)).toEqual({
      ok: false,
      errors: { notes: 'tooLong' },
    });
  });

  it('rejects every non-https link in one result', () => {
    const result = applyProjectEdit(
      makeProject(),
      makeInput({ links: { repo: 'http://x.pl', pr: 'javascript:alert(1)', deploy: 'nie-url' } }),
      ctx,
    );
    expect(result).toEqual({
      ok: false,
      errors: { repo: 'notHttps', pr: 'notHttps', deploy: 'notHttps' },
    });
  });
});

describe('toEditInput', () => {
  it('maps null links to empty strings and round-trips', () => {
    const project = makeProject();
    const input = toEditInput(project);
    expect(input.links).toEqual({ repo: 'https://github.com/KokkerStar/Menu', pr: '', deploy: '' });
    expect(input.newChange).toBe('');
    expect(applyProjectEdit(project, input, ctx)).toEqual({
      ok: true,
      project: { ...project, updatedAt: 1000 },
    });
  });
});

describe('formatLocalDate', () => {
  it('formats the local date with leading zeros', () => {
    expect(formatLocalDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
```

`src/domain/parseProjects.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { parseProjects } from './parseProjects';
import { seedProjects } from './seedProjects';

function seedCopy(): Record<string, unknown>[] {
  return JSON.parse(JSON.stringify(seedProjects)) as Record<string, unknown>[];
}

describe('parseProjects', () => {
  it('accepts a JSON copy of the seed data', () => {
    expect(parseProjects(seedCopy())).toEqual(seedProjects);
  });

  it('accepts an empty list', () => {
    expect(parseProjects([])).toEqual([]);
  });

  it.each([null, {}, 'x'])('rejects non-list value %j', (value) => {
    expect(parseProjects(value)).toBeNull();
  });

  const broken: Array<[string, (p: Record<string, unknown>) => void]> = [
    ['missing notes', (p) => delete p.notes],
    ['unknown status', (p) => (p.status = 'paused')],
    ['invalid id', (p) => (p.id = 'Menu X')],
    ['blank name', (p) => (p.name = '  ')],
    ['stage too long', (p) => (p.stage = 'a'.repeat(121))],
    [
      '11 changes',
      (p) =>
        (p.recentChanges = Array.from({ length: 11 }, () => ({ date: '2026-12-01', text: 'x' }))),
    ],
    ['bad change date', (p) => (p.recentChanges = [{ date: '19.12.2026', text: 'x' }])],
    ['http link', (p) => (p.links = { repo: 'http://x.pl', pr: null, deploy: null })],
    ['string updatedAt', (p) => (p.updatedAt = '1')],
  ];

  it.each(broken)('rejects the list when one project has %s', (_, breakIt) => {
    const projects = seedCopy();
    breakIt(projects[2]!);
    expect(parseProjects(projects)).toBeNull();
  });

  it('rejects duplicate ids', () => {
    const projects = seedCopy();
    projects[1]!.id = projects[0]!.id;
    expect(parseProjects(projects)).toBeNull();
  });

  it('drops unknown keys', () => {
    const projects = seedCopy();
    projects[0]!.extra = 1;
    expect(parseProjects(projects)?.[0]).not.toHaveProperty('extra');
  });
});
```

Oczekiwane: `npx vitest run src/domain` → nowe pliki czerwone (brak modułów).

- [ ] **Krok 3: zielone** — `projectEdit.ts` i `parseProjects.ts` wg reguł ze specyfikacji. Wskazówki: w `applyProjectEdit` zbieraj błędy do obiektu i zwróć je, zanim zbudujesz projekt; w `parseProjects` sprawdzaj pole po polu i buduj nowy obiekt tylko z pól `Project` (nadmiarowe klucze odpadają). Oczekiwane: `npx vitest run src/domain` zielone.

### Zadanie 3: Storage — `projectRepository.ts` (TDD)

**Pliki:** usuń `src/storage/index.ts`; utwórz `src/storage/projectRepository.ts`, `src/storage/projectRepository.test.ts`.

**Interfejsy:** produkuje `StorageLike`, `STORAGE_KEY`, `LoadResult`, `ProjectRepository`, `createProjectRepository`, `createMemoryStorage`.

- [ ] **Krok 1: testy czerwone** — `src/storage/projectRepository.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { seedProjects } from '../domain/seedProjects';
import {
  createMemoryStorage,
  createProjectRepository,
  STORAGE_KEY,
  type StorageLike,
} from './projectRepository';

const throwingStorage: StorageLike = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota');
  },
};

describe('createProjectRepository', () => {
  it('returns empty when nothing is stored', () => {
    expect(createProjectRepository(createMemoryStorage()).load()).toEqual({ kind: 'empty' });
  });

  it('saves a versioned envelope and loads it back', () => {
    const storage = createMemoryStorage();
    const repository = createProjectRepository(storage);
    expect(repository.save(seedProjects)).toBe(true);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toEqual({
      version: 1,
      projects: seedProjects,
    });
    expect(repository.load()).toEqual({ kind: 'ok', projects: seedProjects });
  });

  it.each(['{zły', '{"version":2,"projects":[]}', '{"version":1}'])(
    'returns error for stored value %s',
    (raw) => {
      const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
      expect(createProjectRepository(storage).load()).toEqual({ kind: 'error' });
    },
  );

  it('returns error when getItem throws and false when setItem throws', () => {
    const repository = createProjectRepository(throwingStorage);
    expect(repository.load()).toEqual({ kind: 'error' });
    expect(repository.save(seedProjects)).toBe(false);
  });
});
```

- [ ] **Krok 2: zielone** — `getItem` i `JSON.parse` w `try/catch`; kopertę sprawdź (`version === 1`, `Array.isArray(projects)`), zawartości listy nie waliduj (to robi `app`). `createMemoryStorage` na `Map`. Oczekiwane: `npx vitest run src/storage` zielone.

### Zadanie 4: App — `projectService.ts` (TDD)

**Pliki:** usuń `src/app/index.ts`; utwórz `src/app/projectService.ts`, `src/app/projectService.test.ts`.

**Interfejsy:** konsumuje `parseProjects`, `applyProjectEdit`, `ProjectRepository`; produkuje `ServiceState`, `UpdateResult`, `ProjectService`, `createProjectService`.

- [ ] **Krok 1: testy czerwone** — `src/app/projectService.test.ts`:

```ts
import { describe, expect, it, vi } from 'vitest';
import type { Project } from '../domain/project';
import { toEditInput } from '../domain/projectEdit';
import { seedProjects } from '../domain/seedProjects';
import {
  createMemoryStorage,
  createProjectRepository,
  STORAGE_KEY,
  type StorageLike,
} from '../storage/projectRepository';
import { createProjectService } from './projectService';

const menu = seedProjects.find((p) => p.id === 'menu')!;

function setup(storage: StorageLike = createMemoryStorage()) {
  const service = createProjectService({
    repository: createProjectRepository(storage),
    seed: seedProjects,
    now: () => 1000,
    today: () => '2026-12-20',
  });
  return { service, storage };
}

function stored(storage: StorageLike): Project[] {
  return (JSON.parse(storage.getItem(STORAGE_KEY)!) as { projects: Project[] }).projects;
}

describe('createProjectService — start', () => {
  it('saves and shows the seed on first run', () => {
    const { service, storage } = setup();
    expect(service.getState()).toEqual({ kind: 'ready', projects: seedProjects });
    expect(stored(storage)).toEqual(seedProjects);
  });

  it('reads only the stored projects afterwards', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, projects: [menu] }),
    });
    expect(setup(storage).service.getState()).toEqual({ kind: 'ready', projects: [menu] });
  });

  it.each([
    ['broken JSON', '{'],
    ['invalid project', JSON.stringify({ version: 1, projects: [{ ...menu, status: 'paused' }] })],
  ])('shows error and keeps storage untouched for %s', (_, raw) => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
    const { service } = setup(storage);
    expect(service.getState()).toEqual({ kind: 'error' });
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
  });
});

describe('createProjectService — updateProject', () => {
  it('updates state and storage and notifies once', () => {
    const { service, storage } = setup();
    const listener = vi.fn();
    service.subscribe(listener);
    const before = service.getState();
    expect(service.getState()).toBe(before);

    const result = service.updateProject('menu', { ...toEditInput(menu), stage: 'T27' });

    expect(result).toEqual({ ok: true });
    expect(listener).toHaveBeenCalledTimes(1);
    const state = service.getState();
    expect(state).not.toBe(before);
    if (state.kind !== 'ready') throw new Error('expected ready');
    expect(state.projects.find((p) => p.id === 'menu')).toMatchObject({
      stage: 'T27',
      updatedAt: 1000,
    });
    expect(stored(storage).find((p) => p.id === 'menu')?.stage).toBe('T27');
  });

  it('rejects invalid input without touching state or storage', () => {
    const { service, storage } = setup();
    const listener = vi.fn();
    service.subscribe(listener);
    const before = service.getState();
    const raw = storage.getItem(STORAGE_KEY);

    const result = service.updateProject('menu', {
      ...toEditInput(menu),
      links: { repo: 'http://x.pl', pr: '', deploy: '' },
    });

    expect(result).toEqual({ ok: false, reason: 'invalid', errors: { repo: 'notHttps' } });
    expect(service.getState()).toBe(before);
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
    expect(listener).not.toHaveBeenCalled();
  });

  it('returns notFound for an unknown id', () => {
    const { service } = setup();
    expect(service.updateProject('nope', toEditInput(menu))).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });

  it('returns saveFailed and keeps state when setItem throws', () => {
    const memory = createMemoryStorage();
    let failSave = false;
    const storage: StorageLike = {
      getItem: (key) => memory.getItem(key),
      setItem: (key, value) => {
        if (failSave) throw new Error('quota');
        memory.setItem(key, value);
      },
    };
    const { service } = setup(storage);
    const before = service.getState();
    failSave = true;

    const result = service.updateProject('menu', { ...toEditInput(menu), stage: 'T27' });

    expect(result).toEqual({ ok: false, reason: 'saveFailed' });
    expect(service.getState()).toBe(before);
  });

  it('stops notifying after unsubscribe', () => {
    const { service } = setup();
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);
    unsubscribe();
    service.updateProject('menu', { ...toEditInput(menu), stage: 'T27' });
    expect(listener).not.toHaveBeenCalled();
  });
});
```

- [ ] **Krok 2: zielone** — stan startowy liczony raz w `createProjectService`; `getState` zwraca zmienną `state`, którą podmieniasz tylko po udanym `save`; słuchacze w `Set`. Oczekiwane: `npx vitest run src/app` zielone.

### Zadanie 5: UI — formularz, karta, App, main (TDD)

**Pliki:** utwórz `src/ui/ProjectEditForm.tsx`, `src/ui/ProjectEditForm.test.tsx`; zmień `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`, `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`, `src/main.tsx`.

- [ ] **Krok 1: testy czerwone** — `src/ui/ProjectEditForm.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UpdateResult } from '../app/projectService';
import type { Project } from '../domain/project';
import type { ProjectEditInput } from '../domain/projectEdit';
import { ProjectEditForm } from './ProjectEditForm';

afterEach(cleanup);

const project: Project = {
  id: 'menu',
  name: 'Menu',
  status: 'almostDone',
  stage: 'T26',
  nextStep: 'Wdrożenie T26',
  recentChanges: [],
  links: { repo: 'https://github.com/KokkerStar/Menu', pr: null, deploy: null },
  notes: '',
  updatedAt: 0,
};

function setup(result: UpdateResult) {
  const user = userEvent.setup();
  const onSave = vi.fn<(input: ProjectEditInput) => UpdateResult>(() => result);
  const onDone = vi.fn();
  render(<ProjectEditForm project={project} onSave={onSave} onDone={onDone} />);
  return { user, onSave, onDone };
}

describe('ProjectEditForm', () => {
  it('submits the edited values once and calls onDone on success', async () => {
    const { user, onSave, onDone } = setup({ ok: true });
    await user.selectOptions(screen.getByLabelText('Status'), 'aktywny');
    await user.clear(screen.getByLabelText('Etap'));
    await user.type(screen.getByLabelText('Etap'), 'T27');
    await user.type(screen.getByLabelText('Nowy wpis w Ostatnich zmianach'), 'T26 gotowe');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(onSave).toHaveBeenCalledTimes(1);
    expect(onSave).toHaveBeenCalledWith({
      status: 'active',
      stage: 'T27',
      nextStep: 'Wdrożenie T26',
      notes: '',
      links: { repo: 'https://github.com/KokkerStar/Menu', pr: '', deploy: '' },
      newChange: 'T26 gotowe',
    });
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('shows the field error and focuses the first invalid field', async () => {
    const { user, onDone } = setup({ ok: false, reason: 'invalid', errors: { repo: 'notHttps' } });
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    const repo = screen.getByLabelText('Repo');
    expect(screen.getByText('Adres musi zaczynać się od https://')).toBeDefined();
    expect(repo.getAttribute('aria-invalid')).toBe('true');
    expect(repo.getAttribute('aria-describedby')).toBe('edit-menu-repo-error');
    expect(document.activeElement).toBe(repo);
    expect(onDone).not.toHaveBeenCalled();
  });

  it('shows a length error with the limit', async () => {
    const { user } = setup({ ok: false, reason: 'invalid', errors: { stage: 'tooLong' } });
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(screen.getByText('Za długi tekst (maks. 120 znaków).')).toBeDefined();
  });

  it('keeps the form open with an alert when saving fails', async () => {
    const { user, onDone } = setup({ ok: false, reason: 'saveFailed' });
    await user.type(screen.getByLabelText('Notatki'), 'ważne');
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));

    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się zapisać zmian. Spróbuj ponownie.',
    );
    expect((screen.getByLabelText('Notatki') as HTMLTextAreaElement).value).toBe('ważne');
    expect(onDone).not.toHaveBeenCalled();
  });
});
```

`src/ui/ProjectCard.test.tsx` (cały plik; istniejące testy T01 dostają `onSave={okSave}`):

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { UpdateResult } from '../app/projectService';
import type { Project } from '../domain/project';
import { ProjectCard } from './ProjectCard';

afterEach(cleanup);

const okSave = (): UpdateResult => ({ ok: true });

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
    render(<ProjectCard project={makeProject()} onSave={okSave} />);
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
    render(<ProjectCard project={makeProject({ recentChanges })} onSave={okSave} />);
    expect(screen.getByText('najnowsza')).toBeDefined();
    expect(screen.getByText('druga')).toBeDefined();
    expect(screen.queryByText('najstarsza')).toBeNull();
  });

  it('shows a dash for an empty stage', () => {
    render(<ProjectCard project={makeProject({ stage: '' })} onSave={okSave} />);
    expect(screen.getByText('—')).toBeDefined();
  });

  it('renders only safe links, opening in a new tab', () => {
    const links = { repo: 'https://github.com/KokkerStar/Menu', pr: 'http://x', deploy: null };
    render(<ProjectCard project={makeProject({ links })} onSave={okSave} />);
    const repo = screen.getByRole('link', { name: 'Repo' });
    expect(repo.getAttribute('href')).toBe('https://github.com/KokkerStar/Menu');
    expect(repo.getAttribute('target')).toBe('_blank');
    expect(repo.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'PR' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Wdrożenie' })).toBeNull();
  });

  it('shows notes only when they are not empty', () => {
    render(<ProjectCard project={makeProject({ notes: 'Pamiętaj o T27' })} onSave={okSave} />);
    expect(screen.getByText('Notatki')).toBeDefined();
    expect(screen.getByText('Pamiętaj o T27')).toBeDefined();
    cleanup();
    render(<ProjectCard project={makeProject({ notes: '' })} onSave={okSave} />);
    expect(screen.queryByText('Notatki')).toBeNull();
  });

  it('names the recent changes region by its heading', () => {
    render(<ProjectCard project={makeProject()} onSave={okSave} />);
    expect(screen.getByRole('region', { name: 'Ostatnie zmiany' })).toBeDefined();
  });

  it('opens the edit form with focus on status and current values', async () => {
    const user = userEvent.setup();
    render(<ProjectCard project={makeProject()} onSave={okSave} />);
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    expect(screen.getByRole('form', { name: 'Edycja: Menu' })).toBeDefined();
    expect(document.activeElement).toBe(screen.getByLabelText('Status'));
    expect((screen.getByLabelText('Etap') as HTMLInputElement).value).toBe(
      'T26 — odejmowanie zapasów',
    );
  });

  it.each([
    [
      'Anuluj',
      async (user: ReturnType<typeof userEvent.setup>) => {
        await user.click(screen.getByRole('button', { name: 'Anuluj' }));
      },
    ],
    [
      'Escape',
      async (user: ReturnType<typeof userEvent.setup>) => {
        await user.keyboard('{Escape}');
      },
    ],
  ])('closes without saving on %s and returns focus', async (_, close) => {
    const user = userEvent.setup();
    const onSave = vi.fn(okSave);
    render(<ProjectCard project={makeProject()} onSave={onSave} />);
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    await close(user);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByRole('form')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edytuj Menu' }));
  });

  it('returns to the view with focus on Edytuj after a successful save', async () => {
    const user = userEvent.setup();
    render(<ProjectCard project={makeProject()} onSave={okSave} />);
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(screen.queryByRole('form')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edytuj Menu' }));
  });
});
```

`src/ui/App.test.tsx` (cały plik):

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { createProjectService } from '../app/projectService';
import { seedProjects } from '../domain/seedProjects';
import {
  createMemoryStorage,
  createProjectRepository,
  STORAGE_KEY,
  type StorageLike,
} from '../storage/projectRepository';
import { App } from './App';

afterEach(cleanup);

function makeService(storage: StorageLike) {
  return createProjectService({
    repository: createProjectRepository(storage),
    seed: seedProjects,
    now: () => 1000,
    today: () => '2026-12-20',
  });
}

describe('App', () => {
  it('renders the title and one card per project in board order', () => {
    render(<App service={makeService(createMemoryStorage())} />);
    expect(screen.getByRole('heading', { level: 1, name: 'Consol' })).toBeDefined();
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(names).toEqual(['Consol', 'Kapitał i budżet', 'Menu', 'Ideas', 'Learnter']);
  });

  it('shows an error instead of the board when stored data is corrupt', () => {
    render(<App service={makeService(createMemoryStorage({ [STORAGE_KEY]: '{' }))} />);
    expect(screen.getByRole('alert').textContent).toContain(
      'Nie udało się odczytać zapisanych danych',
    );
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  });

  it('keeps an edit after a simulated reload', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    render(<App service={makeService(storage)} />);

    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    const form = screen.getByRole('form', { name: 'Edycja: Menu' });
    await user.clear(within(form).getByLabelText('Etap'));
    await user.type(within(form).getByLabelText('Etap'), 'T27 — ilości na karcie');
    await user.click(within(form).getByRole('button', { name: 'Zapisz' }));
    expect(screen.getByText('T27 — ilości na karcie')).toBeDefined();

    cleanup();
    render(<App service={makeService(storage)} />);
    expect(screen.getByText('T27 — ilości na karcie')).toBeDefined();
  });
});
```

- [ ] **Krok 2: zielone** — komponenty wg „Kontraktów → UI” specyfikacji. Id pól formularza: `edit-<project.id>-<pole>` (`status`, `stage`, `nextStep`, `repo`, `pr`, `deploy`, `notes`, `newChange`), komunikat błędu: `edit-<project.id>-<pole>-error`; test sprawdza `edit-menu-repo-error`. Id nagłówka zmian: `project-<project.id>-changes`. Kolejność pól (też dla „pierwszego błędnego”): Status, Etap, Następny krok, Repo, PR, Wdrożenie, Notatki, Nowy wpis. `main.tsx` jak w specyfikacji. Oczekiwane: `npm test` → 68 zielonych.
- [ ] **Krok 3: style** (`App.css`, skill `frontend-design`): formularz w jednej kolumnie, pola `width: 100%` z `box-sizing: border-box`, etykieta nad polem; przyciski min. 44 px wysokości, „Zapisz” wyróżniony (`--color-focus` jako tło, biały tekst), „Anuluj” i „Edytuj” w stylu odnośników karty; komunikat błędu w kolorze o kontraście ≥ 4.5:1 na białym (np. `#b91c1c`, nowa custom property); `:focus-visible` z obrysem `--color-focus` dla pól i przycisków; notatki `white-space: pre-wrap; overflow-wrap: anywhere`.

### Zadanie 6: Checki, ręczne sprawdzenie, PR

**Pliki:** brak nowych.

- [ ] **Krok 1:** `npm run check`. Oczekiwane: typecheck 0, lint 0/0, Prettier „All matched files use Prettier code style!”, 68 testów zielonych, build OK.
- [ ] **Krok 2:** `npm run dev`; w przeglądarce: (a) edytuj Menu (etap, nowy wpis), odśwież → zmiany zostają; (b) wpisz `http://x.pl` w „Repo” → komunikat i fokus na polu; (c) cała edycja samą klawiaturą (Tab, Enter, Escape) z widocznym fokusem; (d) 360 px → formularz bez poziomego przewijania. Opisz wynik w raporcie.
- [ ] **Krok 3:** commit, `git push -u origin t02-storage-edit`, PR do `main` z szablonu (raport + pakiet). Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
