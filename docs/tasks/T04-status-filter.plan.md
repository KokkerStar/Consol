# T04 — Filtr statusu i liczniki: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 2–4, `frontend-design` i `vercel-react-best-practices` w zadaniach 3–4, `web-design-guidelines` w zadaniu 5.

**Cel:** filtr statusu z licznikami w nagłówku; otwarty formularz edycji nie znika po zmianie filtra ani po usunięciu projektu w innym oknie.

**Architektura:** `domain/statusFilter.ts` (liczniki i lista kart) → `ui/StatusFilterBar` (przyciski) → `ui/App` (filtr i szkice w stanie lokalnym). `app/` i `storage/` bez zmian.

**Stack:** bez zmian, bez nowych zależności.

**Spec:** [`docs/tasks/T04-status-filter.md`](T04-status-filter.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji.
- Filtr i szkice żyją w stanie `App`; nic nowego nie trafia do `localStorage`.
- Istniejące testy zostają bez zmian poza importami i nowymi propami.

## Review Focus

1. **Zmiana filtra kasuje wpisany tekst** → zadanie 4, „keeps an open form when the filter changes, until it is closed”.
2. **Inne okno przenosi edytowany projekt poza filtr** → zadanie 4, „keeps an open form when another window moves the project out of the filter”.
3. **„Zapisz” przed odświeżeniem przywraca usunięty projekt** → zadanie 4, „does not bring a removed project back when saving before a refresh”.
4. **Zapisana karta znika bez wyjaśnienia, a fokus przepada** → zadanie 4, „explains why a saved card leaves the filter”.
5. **Szkic zostaje po stanie `error` i na stałe omija filtr** → zadanie 4, „forgets open forms after a read error”.

---

### Zadanie 1: Gałąź

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t04-status-filter`; `npm ci`; `npm test`. Oczekiwane: 103 zielone.

### Zadanie 2: Domena — `statusFilter.ts` (TDD)

**Pliki:** utwórz `src/domain/statusFilter.ts`, `src/domain/statusFilter.test.ts`.

**Interfejsy:** produkuje `StatusFilter`, `FILTER_ORDER`, `FILTER_LABELS`, `matchesFilter`, `countByFilter`, `boardProjects`.

- [ ] **Krok 1: testy czerwone** — `src/domain/statusFilter.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { sortProjects, type Project } from './project';
import { seedProjects } from './seedProjects';
import { boardProjects, countByFilter } from './statusFilter';

const menu = seedProjects.find((p) => p.id === 'menu')!;
const ids = (projects: readonly Project[]) => projects.map((p) => p.id);

describe('countByFilter', () => {
  it('counts projects per filter', () => {
    expect(countByFilter(seedProjects)).toEqual({
      all: 5,
      active: 2,
      almostDone: 1,
      idea: 0,
      done: 2,
    });
    expect(countByFilter([])).toEqual({ all: 0, active: 0, almostDone: 0, idea: 0, done: 0 });
  });
});

describe('boardProjects', () => {
  it('shows matching projects in board order', () => {
    expect(boardProjects(seedProjects, 'all', [])).toEqual(sortProjects(seedProjects));
    expect(ids(boardProjects(seedProjects, 'active', []))).toEqual(['consol', 'capital']);
    expect(boardProjects(seedProjects, 'idea', [])).toEqual([]);
  });

  it('keeps a draft outside the filter, once and in its current version', () => {
    const stale = { ...menu, stage: 'stary etap' };
    const active = boardProjects(seedProjects, 'active', [stale]);
    expect(ids(active)).toEqual(['consol', 'capital', 'menu']);
    expect(active[2]).toEqual(menu);
    expect(ids(boardProjects(seedProjects, 'almostDone', [stale]))).toEqual(['menu']);
  });

  it('keeps a draft of a removed project', () => {
    const others = seedProjects.filter((p) => p.id !== 'menu');
    expect(boardProjects(others, 'active', [menu])).toContainEqual(menu);
    expect(boardProjects([], 'all', [menu])).toEqual([menu]);
  });
});
```

- [ ] **Krok 2: zielone.** Oczekiwane: `npx vitest run src/domain` zielone.

### Zadanie 3: UI — `StatusFilterBar` i `ProjectEditForm` (TDD)

**Pliki:** utwórz `src/ui/StatusFilterBar.tsx`, `src/ui/StatusFilterBar.test.tsx`; zmień `src/ui/ProjectEditForm.tsx`, `src/ui/ProjectEditForm.test.tsx`.

**Interfejsy:** konsumuje `countByFilter`, `FILTER_ORDER`, `FILTER_LABELS`; produkuje `StatusFilterBar` i prop `removed` wg „Kontrakty → UI”.

- [ ] **Krok 1: testy czerwone** — `src/ui/StatusFilterBar.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { seedProjects } from '../domain/seedProjects';
import { countByFilter } from '../domain/statusFilter';
import { StatusFilterBar } from './StatusFilterBar';

afterEach(cleanup);

describe('StatusFilterBar', () => {
  it('shows counts, marks the selected filter and reports a click', async () => {
    const user = userEvent.setup();
    const onChange = vi.fn();
    render(
      <StatusFilterBar counts={countByFilter(seedProjects)} value="active" onChange={onChange} />,
    );
    expect(screen.getByRole('group', { name: 'Filtr statusu' })).toBeDefined();
    const expected = ['Wszystkie 5', 'Aktywne 2', 'Prawie gotowe 1', 'Pomysły 0', 'Zakończone 2'];
    expect(screen.getAllByRole('button').map((b) => b.textContent)).toEqual(expected);
    const pressed = screen.getAllByRole('button').map((b) => b.getAttribute('aria-pressed'));
    expect(pressed).toEqual(['false', 'true', 'false', 'false', 'false']);

    await user.click(screen.getByRole('button', { name: 'Pomysły 0' }));
    expect(onChange).toHaveBeenCalledTimes(1);
    expect(onChange).toHaveBeenCalledWith('idea');
  });
});
```

`src/ui/ProjectEditForm.test.tsx`: dodaj `fireEvent` do importu z `@testing-library/react`; `<ProjectEditForm …>` w `setup` dostaje `removed={false}`. Dopisz na końcu `describe`:

```tsx
  it('keeps text and focus but blocks saving once the project is removed', async () => {
    const user = userEvent.setup();
    const onSave = vi.fn((): UpdateResult => ({ ok: true }));
    const onDone = vi.fn();
    const props = { project, onSave, onDone };
    const { rerender } = render(<ProjectEditForm {...props} removed={false} />);
    const stage = screen.getByLabelText<HTMLInputElement>('Etap');
    await user.clear(stage);
    await user.type(stage, 'Niezapisane');

    rerender(<ProjectEditForm {...props} removed />);

    expect(stage.isConnected).toBe(true);
    expect(stage.value).toBe('Niezapisane');
    expect(document.activeElement).toBe(stage);
    expect(screen.getByRole('alert').textContent).toBe(
      'Ten projekt usunięto w innym oknie. Zmian nie da się zapisać. Skopiuj potrzebny tekst, zanim zamkniesz formularz.',
    );
    expect(screen.queryByRole('button', { name: 'Zapisz' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Anuluj' })).toBeNull();
    fireEvent.submit(screen.getByRole('form'));
    expect(onSave).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Zamknij' }));
    expect(onDone).toHaveBeenCalledTimes(1);
  });

  it('closes with Escape when the project is removed', async () => {
    const user = userEvent.setup();
    const onDone = vi.fn();
    render(
      <ProjectEditForm project={project} removed onSave={() => ({ ok: true })} onDone={onDone} />,
    );
    await user.keyboard('{Escape}');
    expect(onDone).toHaveBeenCalledTimes(1);
  });
```

- [ ] **Krok 2: zielone.** Wskazówki: spacja między etykietą a licznikiem musi być w tekście przycisku (sam odstęp w CSS daje nazwę „Aktywne2”); `handleSubmit` kończy się przed `onSave`, gdy `removed`; wynik `notFound` czyści oba komunikaty błędu. Oczekiwane: `npx vitest run src/ui/StatusFilterBar.test.tsx src/ui/ProjectEditForm.test.tsx` zielone. `npm run typecheck` przejdzie dopiero po zadaniu 4 (`ProjectCard` nie przekazuje jeszcze `removed`).

### Zadanie 4: UI — `ProjectCard` i `App` (TDD)

**Pliki:** zmień `src/ui/ProjectCard.tsx`, `src/ui/ProjectCard.test.tsx`, `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`.

**Interfejsy:** konsumuje wszystko z zadań 2 i 3 oraz `ProjectService.refresh`.

- [ ] **Krok 1: testy czerwone** — `src/ui/ProjectCard.test.tsx`: obok `okRemove` stała `const noop = () => {};`; każdy istniejący `<ProjectCard …>` dostaje `removed={false} onEditingChange={noop}`. Dopisz na końcu `describe`:

```tsx
  it('reports when editing starts and ends', async () => {
    const user = userEvent.setup();
    const onEditingChange = vi.fn();
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={onEditingChange}
      />,
    );
    expect(onEditingChange).not.toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    expect(onEditingChange.mock.calls).toEqual([[true]]);
    await user.click(screen.getByRole('button', { name: 'Anuluj' }));
    expect(onEditingChange.mock.calls).toEqual([[true], [false]]);
  });
```

`src/ui/App.test.tsx`: dodaj `import type { Project } from '../domain/project';`. Dopisz na końcu pliku:

```tsx
describe('App — status filter', () => {
  const names = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  const button = (name: string) => screen.getByRole('button', { name });
  const pressed = () =>
    within(screen.getByRole('group', { name: 'Filtr statusu' }))
      .getAllByRole('button')
      .filter((b) => b.getAttribute('aria-pressed') === 'true')
      .map((b) => b.textContent);
  const status = () => screen.getByRole('status').textContent;
  const stage = () => screen.getByLabelText<HTMLInputElement>('Etap');
  const menu = seedProjects.find((p) => p.id === 'menu')!;

  /** Tablica i drugie okno na tej samej pamięci. */
  function setup(projects: readonly Project[] = seedProjects) {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, projects }),
    });
    const service = makeService(storage);
    const other = makeService(storage);
    render(<App service={service} />);
    return { user: userEvent.setup(), storage, service, other };
  }

  async function typeStage(user: ReturnType<typeof userEvent.setup>) {
    await user.click(button('Edytuj Menu'));
    await user.clear(stage());
    await user.type(stage(), 'Niezapisane');
  }

  it('filters the board and starts from all after a remount', async () => {
    const { user, service } = setup();
    await user.click(button('Aktywne 2'));
    expect(names()).toEqual(['Consol', 'Kapitał i budżet']);
    expect(document.activeElement).toBe(button('Aktywne 2'));
    cleanup();
    render(<App service={service} />);
    expect(pressed()).toEqual(['Wszystkie 5']);
    expect(names()).toHaveLength(5);
  });

  it('offers to show all projects when nothing matches', async () => {
    const { user } = setup();
    await user.click(button('Pomysły 0'));
    expect(screen.getByText('Brak projektów w filtrze „Pomysły”.')).toBeDefined();
    await user.click(button('Pokaż wszystkie'));
    expect(names()).toHaveLength(5);
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('hides the filter on an empty board and on a read error', () => {
    setup([]);
    expect(screen.queryByRole('group', { name: 'Filtr statusu' })).toBeNull();
    cleanup();
    render(<App service={makeService(createMemoryStorage({ [STORAGE_KEY]: '{' }))} />);
    expect(screen.queryByRole('group', { name: 'Filtr statusu' })).toBeNull();
  });

  it.each([
    ['Aktywne 2', 'Wszystkie 6'],
    ['Pomysły 0', 'Pomysły 1'],
  ])('shows a project added under the filter %s', async (filter, selected) => {
    const { user } = setup();
    await user.click(button(filter));
    await user.type(screen.getByLabelText('Nowy projekt'), 'Nowy{Enter}');
    expect(pressed()).toEqual([selected]);
    expect(button('Pomysły 1')).toBeDefined();
    expect(names()).toContain('Nowy');
    expect(status()).toBe('Dodano projekt „Nowy”.');
  });

  it('explains why a saved card leaves the filter', async () => {
    const { user } = setup();
    await user.click(button('Prawie gotowe 1'));
    await user.click(button('Edytuj Menu'));
    await user.selectOptions(screen.getByLabelText('Status'), 'zakończony');
    await user.click(button('Zapisz'));
    expect(names()).toEqual([]);
    expect(status()).toBe('Zapisano „Menu”. Karta jest poza filtrem „Prawie gotowe”.');
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(button('Prawie gotowe 0')).toBeDefined();
    await user.click(button('Zakończone 3'));
    expect(status()).toBe('');
    expect(names()).toContain('Menu');
  });

  it('keeps focus on the card when it still matches after saving', async () => {
    const { user } = setup();
    await user.click(button('Prawie gotowe 1'));
    await user.click(button('Edytuj Menu'));
    await user.click(button('Zapisz'));
    expect(status()).toBe('');
    expect(document.activeElement).toBe(button('Edytuj Menu'));
  });

  it('keeps an open form when the filter changes, until it is closed', async () => {
    const { user } = setup();
    await typeStage(user);
    await user.click(button('Aktywne 2'));
    expect(names()).toEqual(['Consol', 'Kapitał i budżet', 'Menu']);
    expect(stage().value).toBe('Niezapisane');
    await user.click(button('Anuluj'));
    expect(names()).toEqual(['Consol', 'Kapitał i budżet']);
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('keeps an open form when another window moves the project out of the filter', async () => {
    const { user, service, other } = setup();
    await user.click(button('Prawie gotowe 1'));
    await typeStage(user);
    other.updateProject('menu', { ...toEditInput(menu), status: 'done' });
    act(() => service.refresh());
    expect(button('Prawie gotowe 0')).toBeDefined();
    expect(stage().value).toBe('Niezapisane');
    expect(document.activeElement).toBe(stage());
  });

  it('keeps the text when another window removes the edited project', async () => {
    const { user, service, other } = setup();
    await typeStage(user);
    other.removeProject('menu');
    act(() => service.refresh());
    expect(screen.getByRole('alert').textContent).toContain('Ten projekt usunięto w innym oknie.');
    expect(stage().value).toBe('Niezapisane');
    expect(document.activeElement).toBe(stage());
    expect(button('Wszystkie 4')).toBeDefined();
    await user.click(button('Zamknij'));
    expect(names()).not.toContain('Menu');
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('does not bring a removed project back when saving before a refresh', async () => {
    const { user, storage, other } = setup();
    await typeStage(user);
    other.removeProject('menu');
    await user.click(button('Zapisz'));
    expect(screen.getByRole('alert').textContent).toContain('Ten projekt usunięto w innym oknie.');
    expect(stage().value).toBe('Niezapisane');
    expect(storage.getItem(STORAGE_KEY)).not.toContain('"menu"');
  });

  it('keeps the form of the only project after it is removed elsewhere', async () => {
    const { user, service, other } = setup([menu]);
    await typeStage(user);
    other.removeProject('menu');
    act(() => service.refresh());
    expect(stage().value).toBe('Niezapisane');
    expect(screen.queryByText(/^Brak projektów/)).toBeNull();
    await user.click(button('Zamknij'));
    expect(screen.getByText(/^Brak projektów\. Wpisz nazwę/)).toBeDefined();
  });

  it('forgets open forms after a read error', async () => {
    const { user, storage, service } = setup();
    const raw = storage.getItem(STORAGE_KEY)!;
    await typeStage(user);
    storage.setItem(STORAGE_KEY, '{');
    act(() => service.refresh());
    storage.setItem(STORAGE_KEY, raw);
    act(() => service.refresh());
    await user.click(button('Aktywne 2'));
    expect(names()).toEqual(['Consol', 'Kapitał i budżet']);
  });
});
```

- [ ] **Krok 2: zielone** — zachowanie wg tabeli zdarzeń w specyfikacji. Wskazówki:
  - Szkice: `ReadonlyMap<string, Project>` w `useState`, zmieniany tylko w `onEditingChange`; czyszczenie w stanie `error` warunkowym `setState` podczas renderu, bez efektu.
  - `key` elementu listy pozostaje `project.id`, dzięki czemu formularz przeżywa zmianę listy.
  - Po zamknięciu formularza sprawdź kartę w `service.getState()`: zapis zmienił stan wcześniej, niż `App` wyrenderował się ponownie.
  - `removed` licz przy każdym renderze ze stanu serwisu. Projekt dodany ponownie pod tym samym `id` znów pozwala zapisać formularz.

  Oczekiwane: `npm test` → 124 zielone.
- [ ] **Krok 3: style** (`App.css`): pasek filtra pod podtytułem, zawijany przy 360 px; przyciski ≥ 44 px z `:focus-visible` jak `.btn`; wybrany filtr z wypełnieniem i kontrastem tekstu ≥ 4.5:1; licznik z `font-variant-numeric: tabular-nums`; pusty filtr w stylu `.board-empty` z odstępem między tekstem a przyciskiem.

### Zadanie 5: Checki, ręczne sprawdzenie, PR

- [ ] **Krok 1:** `npm run check`. Oczekiwane: typecheck 0, lint 0/0, Prettier OK, 124 testy zielone, build OK.
- [ ] **Krok 2:** `npm run dev`; sprawdź punkt „`npm run dev`” z kryteriów akceptacji (klawiatura, 360 px, dwa okna) i opisz wynik w raporcie.
- [ ] **Krok 3:** commit, `git push -u origin t04-status-filter`, PR do `main` z szablonu (raport + pakiet). Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
