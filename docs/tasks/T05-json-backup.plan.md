# T05 — Eksport i import kopii JSON: plan wdrożenia

> **Dla Budowniczego:** realizuj zadania po kolei, odhaczając kroki (`- [ ]`). Plan uzupełnia specyfikację; przy sprzeczności wygrywa specyfikacja, a rozbieżność opisz w raporcie („Odstępstwa”). Skill `tdd` w zadaniach 2–6, `frontend-design` i `vercel-react-best-practices` w zadaniach 2, 5 i 6, `web-design-guidelines` w zadaniu 7.

**Cel:** pobranie kopii wszystkich projektów i odtworzenie tablicy z pliku po potwierdzeniu; formularz usuniętego projektu nie zamyka się od podwójnego „Zapisz” i nie gubi fokusu.

**Architektura:** `domain/backup.ts` (format i walidacja) → `app/projectService.ts` (`exportBackup`, `importBackup`) → `ui/BackupPanel` (plik, podgląd, komunikaty) → `ui/App` (pobranie pliku, filtr, status, fokus). `storage/` bez zmian.

**Stack:** bez zmian, bez nowych zależności.

**Spec:** [`docs/tasks/T05-json-backup.md`](T05-json-backup.md)

## Global Constraints

- PowerShell 5.1: jedna komenda na linię albo `;`, bez `&&`. LF; pliki tworzy edytor albo `Set-Content -Encoding utf8`.
- Zmieniasz tylko pliki z sekcji „Pliki” specyfikacji.
- Walidacja projektów wyłącznie przez `parseProjects`; do `importBackup` trafia tylko wynik `parseBackup`.
- Istniejące testy zostają bez zmian poza importami, `vi.mock` w `App.test.tsx` i jedną asercją z zadania 2.

## Review Focus

1. **Import kasuje tekst z otwartego formularza** → zadanie 6, „does not import while an edit form is open”.
2. **Anulowany import nadpisuje uszkodzony zapis** → zadanie 6, „overwrites unreadable data only after confirmation”.
3. **Wolno czytany wcześniejszy plik podmienia podgląd nowszego** → zadanie 5, „uses the last chosen file when an earlier read finishes later”.
4. **Kopia pomija zmianę z drugiego okna** → zadanie 4, „exports the freshest stored projects without changing anything”.
5. **Podwójne „Zapisz” gubi niezapisany tekst** → zadanie 2, „keeps the form after a double save of a removed project”.

---

### Zadanie 1: Gałąź

- [ ] **Krok 1:** `fnm use 26`; `git switch main`; `git pull`; `git switch -c t05-json-backup`; `npm ci`; `npm test`. Oczekiwane: 124 zielone.

### Zadanie 2: Stałe przyciski w `ProjectEditForm` (TDD)

**Pliki:** zmień `src/ui/ProjectEditForm.tsx`, `src/ui/ProjectEditForm.test.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`.

- [ ] **Krok 1: testy czerwone.** W `ProjectEditForm.test.tsx`, w teście „keeps text and focus but blocks saving once the project is removed”, zamień asercję o braku „Zapisz” na:

```ts
    expect(screen.getByRole('button', { name: 'Zapisz' }).getAttribute('aria-disabled')).toBe(
      'true',
    );
```

W `App.test.tsx` dopisz na końcu bloku `describe('App — status filter')`:

```tsx
  it('keeps the form after a double save of a removed project', async () => {
    const { user, storage, other } = setup();
    await typeStage(user);
    other.removeProject('menu');
    const save = button('Zapisz');
    save.focus();
    await user.keyboard('{Enter}{Enter}');
    expect(stage().value).toBe('Niezapisane');
    expect(button('Zapisz')).toBe(save);
    expect(document.activeElement).toBe(save);
    expect(save.getAttribute('aria-disabled')).toBe('true');
    expect(storage.getItem(STORAGE_KEY)).not.toContain('"menu"');
  });

  it('keeps focus on the cancel button when another window removes the project', async () => {
    const { user, service, other } = setup();
    await typeStage(user);
    const cancel = button('Anuluj');
    cancel.focus();
    other.removeProject('menu');
    act(() => service.refresh());
    expect(document.activeElement).toBe(cancel);
    expect(cancel.textContent).toBe('Zamknij');
    await user.keyboard('{Escape}');
    expect(names()).not.toContain('Menu');
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });
```

- [ ] **Krok 2: zielone.** Oba przyciski renderuj bezwarunkowo; od `removed` zależą tylko `aria-disabled` i tekst drugiego przycisku. Istniejąca blokada w `handleSubmit` zostaje. Oczekiwane: `npm test` → 126 zielone.
- [ ] **Krok 3: styl** `.btn[aria-disabled='true']` (też dla `:hover`): stonowane tło, tekst ≥ 4.5:1, `cursor: not-allowed`, obrys `:focus-visible` bez zmian.

### Zadanie 3: Domena — `backup.ts` (TDD)

**Pliki:** utwórz `src/domain/backup.ts`, `src/domain/backup.test.ts`.

**Interfejsy:** produkuje `ConsolBackup`, `BackupError`, `ParseBackupResult`, `serializeBackup`, `backupFileName`, `parseBackup`.

- [ ] **Krok 1: testy czerwone** — `src/domain/backup.test.ts`:

```ts
import { describe, expect, it } from 'vitest';
import { backupFileName, parseBackup, serializeBackup } from './backup';
import { seedProjects } from './seedProjects';

/** Poprawna kopia z podmienionymi polami. */
function backupText(overrides: Record<string, unknown> = {}): string {
  return JSON.stringify({
    format: 'consol-backup',
    version: 1,
    exportedAt: 1000,
    projects: seedProjects,
    ...overrides,
  });
}
const [first, ...rest] = seedProjects;
const httpLink = { ...first!, links: { ...first!.links, repo: 'http://x.pl' } };

describe('serializeBackup', () => {
  it.each([[seedProjects], [[]]])('round-trips through parseBackup', (projects) => {
    expect(parseBackup(serializeBackup(projects, 1000))).toEqual({
      ok: true,
      backup: { format: 'consol-backup', version: 1, exportedAt: 1000, projects },
    });
  });
});

describe('backupFileName', () => {
  it('contains the local date', () => {
    expect(backupFileName('2026-12-23')).toBe('consol-kopia-2026-12-23.json');
  });
});

describe('parseBackup', () => {
  it.each([
    ['broken JSON', '{'],
    ['a list', '[]'],
    ['null', 'null'],
    ['the localStorage value', JSON.stringify({ version: 1, projects: seedProjects })],
    ['version 0', backupText({ version: 0 })],
    ['a text version', backupText({ version: '1' })],
  ])('rejects %s as notBackup', (_, text) => {
    expect(parseBackup(text)).toEqual({ ok: false, error: 'notBackup' });
  });

  it('recognizes a newer version before checking its content', () => {
    const text = JSON.stringify({ format: 'consol-backup', version: 2, items: {} });
    expect(parseBackup(text)).toEqual({ ok: false, error: 'newerVersion' });
  });

  it.each([
    ['a text exportedAt', { exportedAt: 'x' }],
    ['exportedAt outside the Date range', { exportedAt: 9e15 }],
    ['missing projects', { projects: undefined }],
    ['one http link', { projects: [httpLink, ...rest] }],
    ['duplicate ids', { projects: [first, first] }],
  ])('rejects the whole file with %s as invalidData', (_, overrides) => {
    expect(parseBackup(backupText(overrides))).toEqual({ ok: false, error: 'invalidData' });
  });
});
```

- [ ] **Krok 2: zielone** — kolejność sprawdzeń z tabeli w specyfikacji. Oczekiwane: `npm test` → 141 zielonych.

### Zadanie 4: App — `exportBackup`, `importBackup` (TDD)

**Pliki:** zmień `src/app/projectService.ts`, `src/app/projectService.test.ts`.

**Interfejsy:** używa `serializeBackup`, `backupFileName`; produkuje `ExportResult`, `ImportResult` i dwie metody `ProjectService`.

- [ ] **Krok 1: testy czerwone** — dopisz do `projectService.test.ts` (import `parseBackup` z `../domain/backup`):

```ts
describe('createProjectService — backup', () => {
  it('exports the freshest stored projects without changing anything', () => {
    const { service: a, storage } = setup();
    const { service: b } = setup(storage);
    a.updateProject('menu', { ...toEditInput(menu), stage: 'T27 z okna A' });
    const raw = storage.getItem(STORAGE_KEY);
    const before = b.getState();
    const listener = vi.fn();
    b.subscribe(listener);

    const result = b.exportBackup();

    if (!result.ok) throw new Error('expected ok');
    expect(result.fileName).toBe('consol-kopia-2026-12-20.json');
    expect(parseBackup(result.text)).toEqual({
      ok: true,
      backup: {
        format: 'consol-backup',
        version: 1,
        exportedAt: 1000,
        projects: stored(storage),
      },
    });
    expect(result.text).toContain('T27 z okna A');
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
    expect(b.getState()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it('does not export unreadable data', () => {
    const { service, storage } = setup();
    const before = service.getState();
    storage.setItem(STORAGE_KEY, '{');
    expect(service.exportBackup()).toEqual({ ok: false, reason: 'readFailed' });
    expect(storage.getItem(STORAGE_KEY)).toBe('{');
    expect(service.getState()).toBe(before);
  });

  it('replaces all projects, also for another window after refresh', () => {
    const { service, storage } = setup();
    const { service: other } = setup(storage);
    const listener = vi.fn();
    service.subscribe(listener);
    expect(service.importBackup([menu])).toEqual({ ok: true });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(service.getState()).toEqual({ kind: 'ready', projects: [menu] });
    expect(stored(storage)).toEqual([menu]);
    expect(setup(storage).service.getState()).toEqual({ kind: 'ready', projects: [menu] });
    other.refresh();
    expect(other.getState()).toEqual({ kind: 'ready', projects: [menu] });
  });

  it('recovers from unreadable data', () => {
    const { service, storage } = setup(createMemoryStorage({ [STORAGE_KEY]: '{' }));
    expect(service.getState()).toEqual({ kind: 'error' });
    expect(service.importBackup([menu])).toEqual({ ok: true });
    expect(service.getState()).toEqual({ kind: 'ready', projects: [menu] });
    expect(stored(storage)).toEqual([menu]);
  });

  it('keeps everything when the import cannot be saved', () => {
    const memory = createMemoryStorage();
    setup(memory);
    const raw = memory.getItem(STORAGE_KEY);
    const { service } = setup({
      getItem: (key) => memory.getItem(key),
      setItem: () => {
        throw new Error('quota');
      },
    });
    const before = service.getState();
    const listener = vi.fn();
    service.subscribe(listener);
    expect(service.importBackup([menu])).toEqual({ ok: false, reason: 'saveFailed' });
    expect(service.getState()).toBe(before);
    expect(memory.getItem(STORAGE_KEY)).toBe(raw);
    expect(listener).not.toHaveBeenCalled();
  });
});
```

- [ ] **Krok 2: zielone** — `exportBackup` korzysta z istniejącego `loadBaseProjects`. Oczekiwane: `npm test` → 146 zielonych.

### Zadanie 5: UI — `BackupPanel` (TDD)

**Pliki:** utwórz `src/ui/BackupPanel.tsx`, `src/ui/BackupPanel.test.tsx`.

**Interfejsy:** używa `parseBackup`, `ExportResult`, `ImportResult`, `formatLocalDate` z `domain/projectEdit`; produkuje `BackupPanel` z propami ze specyfikacji.

- [ ] **Krok 1: testy czerwone** — `src/ui/BackupPanel.test.tsx`:

```tsx
// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { ExportResult, ImportResult } from '../app/projectService';
import { serializeBackup } from '../domain/backup';
import type { Project } from '../domain/project';
import { seedProjects } from '../domain/seedProjects';
import { BackupPanel } from './BackupPanel';

afterEach(cleanup);

const exportedAt = new Date(2026, 11, 23, 12).getTime();
const projects = seedProjects.slice(0, 3);
const validText = serializeBackup(projects, exportedAt);
const file = (text: string, name = 'kopia.json') => new File([text], name);
const button = (name: string) => screen.getByRole('button', { name });
const input = () => screen.getByLabelText<HTMLInputElement>('Plik kopii');

function setup({
  boardCount = 5 as number | null,
  editing = false,
  exportResult = { ok: true, fileName: 'k.json', text: '' } as ExportResult,
  importResult = { ok: true } as ImportResult,
} = {}) {
  const onExport = vi.fn(() => exportResult);
  const onImport = vi.fn<(projects: readonly Project[]) => ImportResult>(() => importResult);
  render(<BackupPanel {...{ boardCount, editing, onExport, onImport }} />);
  return { user: userEvent.setup(), onExport, onImport };
}

describe('BackupPanel', () => {
  it('previews a valid file and imports only after confirmation', async () => {
    const { user, onImport } = setup();
    await user.upload(input(), file(validText));
    await screen.findByRole('group', {
      name: 'Kopia z 2026-12-23, liczba projektów: 3. Import zastąpi wszystkie projekty na tablicy (teraz: 5). Tej operacji nie można cofnąć.',
    });
    expect(document.activeElement).toBe(button('Anuluj'));
    expect(onImport).not.toHaveBeenCalled();
    await user.click(button('Zastąp projekty'));
    expect(onImport).toHaveBeenCalledTimes(1);
    expect(onImport).toHaveBeenCalledWith(projects);
    expect(screen.queryByRole('group')).toBeNull();
  });

  it('cancels with the button and Escape, and accepts the same file again', async () => {
    const { user, onImport } = setup();
    const same = file(validText);
    for (const cancel of [() => user.click(button('Anuluj')), () => user.keyboard('{Escape}')]) {
      await user.upload(input(), same);
      await screen.findByRole('group');
      expect(input().value).toBe('');
      await cancel();
      expect(screen.queryByRole('group')).toBeNull();
      expect(document.activeElement).toBe(button('Importuj kopię'));
    }
    expect(onImport).not.toHaveBeenCalled();
  });

  it.each([
    ['{', 'To nie jest plik kopii Consola.'],
    [
      '{"format":"consol-backup","version":2}',
      'Ta kopia pochodzi z nowszej wersji Consola. Odśwież stronę i spróbuj ponownie.',
    ],
    ['{"format":"consol-backup","version":1}', 'Kopia jest uszkodzona. Nic nie zaimportowano.'],
  ])('explains why the file %s is rejected', async (text, message) => {
    const { user } = setup();
    await user.upload(input(), file(text));
    expect((await screen.findByRole('alert')).textContent).toBe(message);
    expect(screen.queryByRole('group')).toBeNull();
    await user.upload(input(), file(validText));
    await screen.findByRole('group');
    expect(screen.queryByRole('alert')).toBeNull();
  });

  it('reports a file that cannot be read', async () => {
    const { user } = setup();
    const broken = file(validText);
    broken.text = () => Promise.reject(new Error('read'));
    await user.upload(input(), broken);
    expect((await screen.findByRole('alert')).textContent).toBe(
      'Nie udało się odczytać pliku. Spróbuj ponownie.',
    );
  });

  it('uses the last chosen file when an earlier read finishes later', async () => {
    const { user } = setup();
    let finishSlow: (text: string) => void = () => {};
    const slow = file('');
    slow.text = () => new Promise((resolve) => (finishSlow = resolve));
    await user.upload(input(), slow);
    await user.upload(input(), file(validText));
    await screen.findByRole('group', { name: /liczba projektów: 3\./ });
    finishSlow(serializeBackup([], exportedAt));
    await Promise.resolve();
    expect(screen.getByRole('group', { name: /liczba projektów: 3\./ })).toBeDefined();
  });

  it('keeps the preview when saving fails', async () => {
    const { user } = setup({ importResult: { ok: false, reason: 'saveFailed' } });
    await user.upload(input(), file(validText));
    await screen.findByRole('group');
    await user.click(button('Zastąp projekty'));
    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się zapisać kopii w przeglądarce. Spróbuj ponownie.',
    );
    expect(screen.getByRole('group')).toBeDefined();
  });

  it('reports a failed export', async () => {
    const { user } = setup({ exportResult: { ok: false, reason: 'readFailed' } });
    await user.click(button('Eksportuj kopię'));
    expect(screen.getByRole('alert').textContent).toBe(
      'Nie udało się utworzyć kopii, bo zapis w przeglądarce jest nieczytelny.',
    );
  });

  it('offers only the import when stored data is unreadable', async () => {
    const { user } = setup({ boardCount: null });
    expect(screen.queryByRole('button', { name: 'Eksportuj kopię' })).toBeNull();
    await user.upload(input(), file(validText));
    await screen.findByRole('group', {
      name: 'Kopia z 2026-12-23, liczba projektów: 3. Import zastąpi nieczytelny zapis w tej przeglądarce. Tej operacji nie można cofnąć.',
    });
  });
});
```

- [ ] **Krok 2: zielone.** Wskazówki:
  - Plik czytaj przez `file.text()` (usuwa BOM); numer odczytu w `useRef` odrzuca spóźnione wyniki.
  - `input.files[0]` pobierz przed wyczyszczeniem `input.value`.
  - Po błędzie pliku fokus na „Importuj kopię”: wybór nowego pliku mógł zamknąć podgląd, w którym był fokus.
  - Tekst podglądu złóż w jeden łańcuch, żeby nazwa grupy była ciągła.

  Oczekiwane: `npm test` → 156 zielonych.

### Zadanie 6: UI — pobieranie, `App`, style (TDD)

**Pliki:** utwórz `src/ui/downloadTextFile.ts`; zmień `src/ui/App.tsx`, `src/ui/App.test.tsx`, `src/ui/App.css`.

**Interfejsy:** używa `BackupPanel`, `exportBackup`, `importBackup`; produkuje `downloadTextFile(fileName: string, text: string): void`.

- [ ] **Krok 1: testy czerwone** — w `App.test.tsx` dodaj importy `vi` (vitest), `parseBackup`, `serializeBackup` i `downloadTextFile`, a `afterEach(cleanup)` zastąp przez:

```tsx
vi.mock('./downloadTextFile', () => ({ downloadTextFile: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});
```

Na końcu pliku dopisz:

```tsx
describe('App — backup', () => {
  const names = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  const button = (name: string) => screen.getByRole('button', { name });
  const stage = () => screen.getByLabelText<HTMLInputElement>('Etap');
  const status = () => screen.getByRole('status').textContent;
  const seedRaw = JSON.stringify({ version: 1, projects: seedProjects });
  const imported = seedProjects.filter((p) => p.id === 'menu' || p.id === 'ideas');

  function setup(raw = seedRaw) {
    const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
    const service = makeService(storage);
    const other = makeService(storage);
    render(<App service={service} />);
    return { user: userEvent.setup(), storage, service, other };
  }

  async function chooseBackup(user: ReturnType<typeof userEvent.setup>) {
    const file = new File([serializeBackup(imported, 1000)], 'kopia.json');
    await user.upload(screen.getByLabelText('Plik kopii'), file);
    await screen.findByRole('button', { name: 'Zastąp projekty' });
  }

  async function typeStage(user: ReturnType<typeof userEvent.setup>) {
    await user.click(button('Edytuj Menu'));
    await user.clear(stage());
    await user.type(stage(), 'Niezapisane');
  }

  it('downloads a backup that can be imported', async () => {
    const { user } = setup();
    await user.click(button('Eksportuj kopię'));
    expect(downloadTextFile).toHaveBeenCalledTimes(1);
    const [fileName, text] = vi.mocked(downloadTextFile).mock.calls[0]!;
    expect(fileName).toBe('consol-kopia-2026-12-20.json');
    expect(parseBackup(text)).toMatchObject({ ok: true, backup: { projects: seedProjects } });
    expect(status()).toBe('Przygotowano plik „consol-kopia-2026-12-20.json”.');
  });

  it('replaces the board, resets the filter and survives a remount', async () => {
    const { user, storage } = setup();
    await user.click(button('Aktywne 2'));
    await chooseBackup(user);
    await user.click(button('Zastąp projekty'));
    expect(names()).toEqual(['Menu', 'Ideas']);
    expect(button('Wszystkie 2').getAttribute('aria-pressed')).toBe('true');
    expect(status()).toBe('Zaimportowano kopię. Liczba projektów: 2.');
    expect(document.activeElement).toBe(screen.getByRole('main'));
    cleanup();
    render(<App service={makeService(storage)} />);
    expect(names()).toEqual(['Menu', 'Ideas']);
  });

  it('does not import while an edit form is open', async () => {
    const { user, storage } = setup();
    await typeStage(user);
    await chooseBackup(user);
    await user.click(button('Zastąp projekty'));
    expect(screen.getByRole('alert').textContent).toBe(
      'Najpierw zapisz albo zamknij otwarte formularze edycji.',
    );
    expect(stage().value).toBe('Niezapisane');
    expect(storage.getItem(STORAGE_KEY)).toBe(seedRaw);
    const form = screen.getByRole('form', { name: 'Edycja: Menu' });
    await user.click(within(form).getByRole('button', { name: 'Anuluj' }));
    await user.click(button('Zastąp projekty'));
    expect(names()).toEqual(['Menu', 'Ideas']);
  });

  it('overwrites unreadable data only after confirmation', async () => {
    const { user, storage } = setup('{');
    await chooseBackup(user);
    await user.click(button('Anuluj'));
    expect(storage.getItem(STORAGE_KEY)).toBe('{');
    await chooseBackup(user);
    await user.click(button('Zastąp projekty'));
    expect(screen.queryByRole('alert')).toBeNull();
    expect(names()).toEqual(['Menu', 'Ideas']);
    expect(status()).toBe('Zaimportowano kopię. Liczba projektów: 2.');
  });
});
```

- [ ] **Krok 2: zielone.** `BackupPanel` i `<p role="status">` stoją poza warunkiem `state.kind`, w tym samym miejscu drzewa w obu stanach. Adres `blob:` zwalniaj w `setTimeout(…, 0)`. Oczekiwane: `npm test` → 160 zielonych.
- [ ] **Krok 3: style** (`App.css`): przyciski panelu w zawijanym wierszu pod formularzem dodawania, `.btn--secondary`; podgląd w stylu istniejącego `.remove-confirm`, „Zastąp projekty” jako `.btn--danger`.

### Zadanie 7: Checki, ręczne sprawdzenie, PR

- [ ] **Krok 1:** `npm run check`. Oczekiwane: typecheck 0, lint 0/0, Prettier OK, 160 testów zielonych, build OK.
- [ ] **Krok 2:** `npm run dev`; sprawdź punkt „`npm run dev`” z kryteriów akceptacji i opisz wynik w raporcie. Projekt usuniesz bez zdarzenia `storage` w konsoli tego samego okna:

```js
const key = 'consol.projects.v1';
const data = JSON.parse(localStorage.getItem(key));
data.projects = data.projects.filter((p) => p.id !== 'menu');
localStorage.setItem(key, JSON.stringify(data));
```

- [ ] **Krok 3:** commit, `git push -u origin t05-json-backup`, PR do `main` z szablonu (raport + pakiet). Gotowe, gdy CI (oba joby) jest zielone na SHA z raportu.
