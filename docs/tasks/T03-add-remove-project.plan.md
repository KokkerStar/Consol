# T03 — Dodawanie i usuwanie projektu: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 2–4, `frontend-design` i `vercel-react-best-practices` w zadaniu 5, `web-design-guidelines` w zadaniu 6.

**Cel:** dodanie pomysłu samą nazwą, usunięcie po potwierdzeniu, bezpieczny zapis przy dwóch oknach, komunikat przy zablokowanym `localStorage`.

**Architektura:** `domain/createProject.ts` (slug i nowy projekt) → `storage/projectRepository.ts` (`openStorage`) → `app/projectService.ts` (każdy zapis od świeżego odczytu, `refresh`) → `ui/` (`AddProjectForm`, `RemoveConfirm`); `main.tsx` nasłuchuje `storage`.

**Stack:** bez zmian, bez nowych zależności.

**Spec:** [`docs/tasks/T03-add-remove-project.md`](T03-add-remove-project.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji.
- `domain` bez Reacta, storage i `Date`; `ui` nie importuje `storage` poza testami; `window.localStorage` i nasłuch `storage` tylko w `main.tsx`.
- Istniejące testy zostają bez zmian poza importami i propem `onRemove`.

## Review Focus

1. **Zapis ze starej listy** kasuje zmianę z drugiego okna → zadanie 4, „keeps a change saved by the other window”.
2. **Nadpisanie zapisu uszkodzonego po starcie** → zadanie 4, „never overwrites data corrupted after start”.
3. **`refresh` gubi tekst w otwartym formularzu** (np. przez zmianę `key` karty) → zadanie 5, „keeps text typed in an open edit form when another window saves”.
4. **Pusta tablica wraca do danych startowych** → zadanie 4, „keeps an empty board after removing the last project”.
5. **Zderzenie `id` w DOM** dla projektu `menu-changes` → zadanie 5, „keeps heading ids unique for ids that end with -changes”.

---

### Zadanie 1: Gałąź

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t03-add-remove-project`; `npm ci`; `npm test`. Oczekiwane: 68 zielonych.

### Zadanie 2: Domena — `createProject.ts` (TDD)

**Pliki:** utwórz `src/domain/createProject.ts`, `src/domain/createProject.test.ts`.

**Interfejsy:** produkuje `NameError`, `CreateResult`, `slugify`, `createProject`.

- [ ] **Krok 1: testy czerwone** — `src/domain/createProject.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { createProject, slugify } from './createProject';
import { parseProjects } from './parseProjects';

describe('slugify', () => {
  it.each([
    ['Kapitał i budżet', 'kapital-i-budzet'],
    ['  Żółć!! 2.0 ', 'zolc-2-0'],
    ['日本', 'projekt'],
  ])('turns %j into %j', (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });
});

describe('createProject', () => {
  it('creates a valid idea from a trimmed name', () => {
    const result = createProject('  Nowy pomysł ', { now: 1000, existingIds: [] });
    if (!result.ok) throw new Error('expected ok');
    expect(result.project).toEqual({
      id: 'nowy-pomysl',
      name: 'Nowy pomysł',
      status: 'idea',
      stage: '',
      nextStep: '',
      recentChanges: [],
      links: { repo: null, pr: null, deploy: null },
      notes: '',
      updatedAt: 1000,
    });
    expect(parseProjects([result.project])).toEqual([result.project]);
  });

  it('uses the first free suffix when the id is taken', () => {
    const result = createProject('Menu', { now: 1000, existingIds: ['menu', 'menu-2'] });
    expect(result.ok && result.project.id).toBe('menu-3');
  });

  it('validates the name length after trimming', () => {
    const ctx = { now: 1000, existingIds: [] };
    expect(createProject('   ', ctx)).toEqual({ ok: false, error: 'empty' });
    expect(createProject(` ${'a'.repeat(60)} `, ctx).ok).toBe(true);
    expect(createProject('a'.repeat(61), ctx)).toEqual({ ok: false, error: 'tooLong' });
  });
});
```

- [ ] **Krok 2: zielone** — reguły ze specyfikacji. Wskazówka: znaki łączące po `normalize('NFD')` usuwa `/\p{M}/gu`; `ł` nie rozkłada się w NFD, więc zamień je wcześniej. Oczekiwane: `npx vitest run src/domain` zielone.

### Zadanie 3: Storage — `openStorage` (TDD)

**Pliki:** zmień `src/storage/projectRepository.ts`, `src/storage/projectRepository.test.ts`.

**Interfejsy:** produkuje `openStorage(get: () => StorageLike): StorageLike`.

- [ ] **Krok 1: testy czerwone** — dodaj `openStorage` do importu z `./projectRepository` i dopisz na końcu pliku:

```ts
describe('openStorage', () => {
  it('returns the storage it can open', () => {
    const storage = createMemoryStorage();
    expect(openStorage(() => storage)).toBe(storage);
  });

  it('turns a blocked storage into read and save errors', () => {
    const repository = createProjectRepository(
      openStorage(() => {
        throw new Error('SecurityError');
      }),
    );
    expect(repository.load()).toEqual({ kind: 'error' });
    expect(repository.save(seedProjects)).toBe(false);
  });
});
```

- [ ] **Krok 2: zielone.** Oczekiwane: `npx vitest run src/storage` zielone.

### Zadanie 4: App — `projectService.ts` (TDD)

**Pliki:** zmień `src/app/projectService.ts`, `src/app/projectService.test.ts`.

**Interfejsy:** konsumuje `createProject`, `parseProjects`, `openStorage` (testy); produkuje `AddResult`, `RemoveResult`, `addProject`, `removeProject`, `refresh`.

- [ ] **Krok 1: testy czerwone** — dodaj `openStorage` do importu z `../storage/projectRepository` i dopisz na końcu pliku:

```ts
const ideas = seedProjects.find((p) => p.id === 'ideas')!;

function projectsOf(service: ReturnType<typeof setup>['service']): readonly Project[] {
  const state = service.getState();
  if (state.kind !== 'ready') throw new Error('expected ready');
  return state.projects;
}

/** Pamięć, której zapis można zepsuć po starcie serwisu. */
function flakyStorage() {
  const memory = createMemoryStorage();
  const control = { failSave: false };
  const storage: StorageLike = {
    getItem: (key) => memory.getItem(key),
    setItem: (key, value) => {
      if (control.failSave) throw new Error('quota');
      memory.setItem(key, value);
    },
  };
  return { storage, control };
}

describe('createProjectService — addProject', () => {
  it('appends an idea to state and storage and notifies once', () => {
    const { service, storage } = setup();
    const listener = vi.fn();
    service.subscribe(listener);

    const result = service.addProject(' Nowy pomysł ');

    if (!result.ok) throw new Error('expected ok');
    expect(result.project).toMatchObject({
      id: 'nowy-pomysl',
      name: 'Nowy pomysł',
      status: 'idea',
      updatedAt: 1000,
    });
    expect(projectsOf(service)).toEqual([...seedProjects, result.project]);
    expect(stored(storage)).toEqual([...seedProjects, result.project]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('rejects an empty name and keeps state on a failed save', () => {
    const { storage, control } = flakyStorage();
    const { service } = setup(storage);
    const before = service.getState();
    expect(service.addProject('')).toEqual({ ok: false, reason: 'invalid', error: 'empty' });
    control.failSave = true;
    expect(service.addProject('Nowy')).toEqual({ ok: false, reason: 'saveFailed' });
    expect(service.getState()).toBe(before);
  });
});

describe('createProjectService — removeProject', () => {
  it('removes the project from state and storage', () => {
    const { service, storage } = setup();
    expect(service.removeProject('menu')).toEqual({ ok: true });
    expect(projectsOf(service).map((p) => p.id)).not.toContain('menu');
    expect(stored(storage)).toEqual(projectsOf(service));
  });

  it('keeps an empty board after removing the last project', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, projects: [menu] }),
    });
    setup(storage).service.removeProject('menu');
    expect(setup(storage).service.getState()).toEqual({ kind: 'ready', projects: [] });
  });

  it('succeeds when another window already removed the project', () => {
    const { service: a, storage } = setup();
    const { service: b } = setup(storage);
    const listener = vi.fn();
    b.subscribe(listener);
    a.removeProject('menu');
    expect(b.removeProject('menu')).toEqual({ ok: true });
    expect(b.getState()).toEqual(a.getState());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps state on a failed save', () => {
    const { storage, control } = flakyStorage();
    const { service } = setup(storage);
    const before = service.getState();
    control.failSave = true;
    expect(service.removeProject('menu')).toEqual({ ok: false, reason: 'saveFailed' });
    expect(service.getState()).toBe(before);
  });
});

describe('createProjectService — two windows', () => {
  const actions: Array<[string, (b: ReturnType<typeof setup>['service']) => void]> = [
    ['updateProject', (b) => b.updateProject('ideas', { ...toEditInput(ideas), stage: 'T17' })],
    ['addProject', (b) => b.addProject('Nowy')],
    ['removeProject', (b) => b.removeProject('ideas')],
  ];

  it.each(actions)('%s keeps a change saved by the other window', (_, act) => {
    const { service: a, storage } = setup();
    const { service: b } = setup(storage);
    a.updateProject('menu', { ...toEditInput(menu), stage: 'T27' });

    act(b);

    expect(stored(storage).find((p) => p.id === 'menu')?.stage).toBe('T27');
    expect(stored(storage)).not.toEqual(projectsOf(a));
    expect(projectsOf(b)).toEqual(stored(storage));
  });

  it('never overwrites data corrupted after start', () => {
    const { service, storage } = setup();
    const before = service.getState();
    const listener = vi.fn();
    service.subscribe(listener);
    storage.setItem(STORAGE_KEY, '{');

    const failed = { ok: false, reason: 'saveFailed' };
    expect(service.updateProject('menu', toEditInput(menu))).toEqual(failed);
    expect(service.addProject('Nowy')).toEqual(failed);
    expect(service.removeProject('menu')).toEqual(failed);

    expect(storage.getItem(STORAGE_KEY)).toBe('{');
    expect(service.getState()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('createProjectService — refresh', () => {
  it('shows what the other window saved', () => {
    const { service: a, storage } = setup();
    const { service: b } = setup(storage);
    const listener = vi.fn();
    b.subscribe(listener);
    a.addProject('Nowy');
    b.refresh();
    expect(b.getState()).toEqual(a.getState());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('switches to error on corrupt data without saving', () => {
    const { service, storage } = setup();
    storage.setItem(STORAGE_KEY, '{');
    service.refresh();
    expect(service.getState()).toEqual({ kind: 'error' });
    expect(storage.getItem(STORAGE_KEY)).toBe('{');
  });

  it('keeps state and saves nothing when the key is gone', () => {
    let raw: string | null = null;
    const { service } = setup({
      getItem: () => raw,
      setItem: (_, value) => {
        raw = value;
      },
    });
    const before = service.getState();
    raw = null;
    service.refresh();
    expect(service.getState()).toBe(before);
    expect(raw).toBeNull();
  });
});

describe('createProjectService — blocked storage', () => {
  it('starts in the error state', () => {
    const { service } = setup(
      openStorage(() => {
        throw new Error('SecurityError');
      }),
    );
    expect(service.getState()).toEqual({ kind: 'error' });
  });
});
```

- [ ] **Krok 2: zielone** — jedna wewnętrzna funkcja daje listę bazową wg tabeli ze specyfikacji i korzystają z niej wszystkie trzy operacje zapisu; `refresh` używa `load` bez `save`. Oczekiwane: `npx vitest run src/app` zielone.

### Zadanie 5: UI i `main.tsx` (TDD)

**Pliki:** utwórz `src/ui/AddProjectForm.tsx`, `src/ui/AddProjectForm.test.tsx`, `src/ui/RemoveConfirm.tsx`; zmień `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`, `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`, `src/main.tsx`.

**Interfejsy:** konsumuje `AddResult`, `RemoveResult`, `openStorage`, `STORAGE_KEY`; propsy komponentów wg „Kontrakty → UI”.

- [ ] **Krok 1: testy czerwone** — `src/ui/AddProjectForm.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { AddResult } from '../app/projectService';
import { seedProjects } from '../domain/seedProjects';
import { AddProjectForm } from './AddProjectForm';

afterEach(cleanup);

const nameField = () => screen.getByLabelText<HTMLInputElement>('Nowy projekt');

describe('AddProjectForm', () => {
  it('adds on Enter, then clears and keeps focus', async () => {
    const user = userEvent.setup();
    const onAdd = vi.fn((): AddResult => ({ ok: true, project: seedProjects[0]! }));
    render(<AddProjectForm onAdd={onAdd} />);
    await user.type(nameField(), 'Nowy pomysł{Enter}');
    expect(onAdd).toHaveBeenCalledTimes(1);
    expect(onAdd).toHaveBeenCalledWith('Nowy pomysł');
    expect(nameField().value).toBe('');
    expect(document.activeElement).toBe(nameField());
  });

  it.each([
    ['empty', 'Podaj nazwę projektu.'],
    ['tooLong', 'Za długi tekst (maks. 60 znaków).'],
  ] as const)('explains the %s error at the field', async (error, message) => {
    const user = userEvent.setup();
    render(<AddProjectForm onAdd={() => ({ ok: false, reason: 'invalid', error })} />);
    await user.click(screen.getByRole('button', { name: 'Dodaj' }));
    const describedBy = nameField().getAttribute('aria-describedby')!;
    expect(document.getElementById(describedBy)?.textContent).toBe(message);
    expect(nameField().getAttribute('aria-invalid')).toBe('true');
    expect(document.activeElement).toBe(nameField());
  });

  it('keeps the name when saving fails and clears the alert on success', async () => {
    const user = userEvent.setup();
    const onAdd = vi
      .fn<(name: string) => AddResult>()
      .mockReturnValueOnce({ ok: false, reason: 'saveFailed' })
      .mockReturnValueOnce({ ok: true, project: seedProjects[0]! });
    render(<AddProjectForm onAdd={onAdd} />);
    await user.type(nameField(), 'Nowy{Enter}');
    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się dodać projektu. Spróbuj ponownie.',
    );
    expect(nameField().value).toBe('Nowy');
    await user.keyboard('{Enter}');
    expect(screen.queryByRole('alert')).toBeNull();
  });
});
```

`src/ui/ProjectCard.test.tsx`: import typów `RemoveResult, UpdateResult`; obok `okSave` stała `const okRemove = (): RemoveResult => ({ ok: true });`; każdy istniejący `<ProjectCard …>` dostaje `onRemove={okRemove}`. Dopisz na końcu `describe`:

```tsx
  it('asks before removing, with focus on Anuluj', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn(okRemove);
    render(<ProjectCard project={makeProject()} onSave={okSave} onRemove={onRemove} />);
    await user.click(screen.getByRole('button', { name: 'Usuń Menu' }));
    expect(
      screen.getByRole('group', {
        name: 'Usunąć projekt „Menu”? Tej operacji nie można cofnąć.',
      }),
    ).toBeDefined();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onRemove).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Usuń projekt' }));
    expect(onRemove).toHaveBeenCalledTimes(1);
  });

  it.each(['{Enter}', '{Escape}'])(
    'cancels removal with %s on Anuluj and returns focus',
    async (key) => {
      const user = userEvent.setup();
      const onRemove = vi.fn(okRemove);
      render(<ProjectCard project={makeProject()} onSave={okSave} onRemove={onRemove} />);
      await user.click(screen.getByRole('button', { name: 'Usuń Menu' }));
      await user.keyboard(key);
      expect(onRemove).not.toHaveBeenCalled();
      expect(screen.queryByRole('group')).toBeNull();
      expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Usuń Menu' }));
    },
  );

  it('keeps the confirmation open with an alert when removal fails', async () => {
    const user = userEvent.setup();
    const onRemove = (): RemoveResult => ({ ok: false, reason: 'saveFailed' });
    render(<ProjectCard project={makeProject()} onSave={okSave} onRemove={onRemove} />);
    await user.click(screen.getByRole('button', { name: 'Usuń Menu' }));
    await user.click(screen.getByRole('button', { name: 'Usuń projekt' }));
    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się usunąć projektu. Spróbuj ponownie.',
    );
    expect(screen.getByRole('group')).toBeDefined();
  });

  it('keeps heading ids unique for ids that end with -changes', () => {
    render(
      <>
        <ProjectCard project={makeProject()} onSave={okSave} onRemove={okRemove} />
        <ProjectCard
          project={makeProject({ id: 'menu-changes', name: 'Menu changes' })}
          onSave={okSave}
          onRemove={okRemove}
        />
      </>,
    );
    const ids = screen.getAllByRole('heading').map((heading) => heading.id);
    expect(new Set(ids).size).toBe(ids.length);
  });
```

`src/ui/App.test.tsx`: dodaj `act` do importu z `@testing-library/react` oraz `import { toEditInput } from '../domain/projectEdit';`. Dopisz na końcu `describe`:

```tsx
  it('adds an idea that survives a simulated reload', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    render(<App service={makeService(storage)} />);
    await user.type(screen.getByLabelText('Nowy projekt'), 'Nowy pomysł{Enter}');

    expect(screen.getByRole('status').textContent).toBe('Dodano projekt „Nowy pomysł”.');
    const names = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    const expected = ['Consol', 'Kapitał i budżet', 'Menu', 'Nowy pomysł', 'Ideas', 'Learnter'];
    expect(names()).toEqual(expected);
    const card = screen.getByRole('article', { name: 'Nowy pomysł' });
    expect(within(card).getByText('pomysł')).toBeDefined();

    cleanup();
    render(<App service={makeService(storage)} />);
    expect(names()).toEqual(expected);
  });

  it('removes a project after confirmation and moves focus to main', async () => {
    const user = userEvent.setup();
    render(<App service={makeService(createMemoryStorage())} />);
    await user.click(screen.getByRole('button', { name: 'Usuń Menu' }));
    await user.click(screen.getByRole('button', { name: 'Usuń projekt' }));
    expect(screen.queryByRole('article', { name: 'Menu' })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Usunięto projekt „Menu”.');
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('shows a hint and the add form on an empty board', () => {
    const raw = JSON.stringify({ version: 1, projects: [] });
    render(<App service={makeService(createMemoryStorage({ [STORAGE_KEY]: raw }))} />);
    expect(
      screen.getByText('Brak projektów. Wpisz nazwę powyżej i wybierz „Dodaj”.'),
    ).toBeDefined();
    expect(screen.getByRole('form', { name: 'Dodaj projekt' })).toBeDefined();
  });

  it('keeps text typed in an open edit form when another window saves', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const service = makeService(storage);
    const other = makeService(storage);
    render(<App service={service} />);
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    await user.clear(screen.getByLabelText('Etap'));
    await user.type(screen.getByLabelText('Etap'), 'W trakcie pisania');

    const ideas = seedProjects.find((p) => p.id === 'ideas')!;
    other.updateProject('ideas', { ...toEditInput(ideas), stage: 'T17 z innego okna' });
    act(() => service.refresh());

    expect(screen.getByText('T17 z innego okna')).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>('Etap').value).toBe('W trakcie pisania');
  });
```

- [ ] **Krok 2: zielone** — komponenty i `main.tsx` wg specyfikacji. Wskazówki: powrót fokusu na „Usuń” tym samym wzorcem co „Edytuj” (`useRef` + `useEffect`); tekst `role="status"` trzyma `App`, a element jest w DOM także z pustym tekstem. Oczekiwane: `npm test` → 103 zielone.
- [ ] **Krok 3: style** (`App.css`): pole i „Dodaj” w jednym wierszu na desktopie, zawijane przy 360 px; przyciski ≥ 44 px; ramka pól ≥ 3:1 i `font-size: 1rem`; „Usuń projekt” w kolorze błędu; `<main>` po fokusie programowym bez obrysu, pozostałe elementy z widocznym `:focus-visible`; długa nazwa w potwierdzeniu zawija się.

### Zadanie 6: Checki, ręczne sprawdzenie, PR

- [ ] **Krok 1:** `npm run check`. Oczekiwane: typecheck 0, lint 0/0, Prettier OK, 103 testy zielone, build OK.
- [ ] **Krok 2:** `npm run dev`; sprawdź punkt „`npm run dev`” z kryteriów akceptacji (dwa okna, zablokowane dane witryny, klawiatura, 360 px) i opisz wynik w raporcie.
- [ ] **Krok 3:** commit, `git push -u origin t03-add-remove-project`, PR do `main` z szablonu (raport + pakiet). Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
