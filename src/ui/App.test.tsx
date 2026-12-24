// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { StrictMode } from 'react';
import { afterEach, describe, expect, it, vi } from 'vitest';
import { createGithubService } from '../app/githubService';
import { createProjectService } from '../app/projectService';
import { createThemeService } from '../app/themeService';
import { parseBackup, serializeBackup } from '../domain/backup';
import type { RepoRef } from '../domain/github';
import type { Project } from '../domain/project';
import { toEditInput } from '../domain/projectEdit';
import { seedProjects } from '../domain/seedProjects';
import type { GithubFetchResult } from '../github/githubClient';
import { createGithubCache } from '../storage/githubCache';
import {
  createMemoryStorage,
  createProjectRepository,
  STORAGE_KEY,
  type StorageLike,
} from '../storage/projectRepository';
import { createThemeStore, THEME_KEY } from '../storage/themeStore';
import { App } from './App';
import { downloadTextFile } from './downloadTextFile';

vi.mock('./downloadTextFile', () => ({ downloadTextFile: vi.fn() }));

afterEach(() => {
  cleanup();
  vi.clearAllMocks();
});

function makeService(storage: StorageLike) {
  return createProjectService({
    repository: createProjectRepository(storage),
    seed: seedProjects,
    now: () => 1000,
    today: () => '2026-12-20',
  });
}

/** GitHub, który nigdy nie odpowiada: testy bez danych z GitHuba. */
function idleGithub() {
  return createGithubService({
    client: { fetchSnapshot: () => new Promise(() => {}) },
    cache: createGithubCache(createMemoryStorage()),
    now: () => 1000,
  });
}

function lightTheme(storage: StorageLike = createMemoryStorage()) {
  return createThemeService({
    store: createThemeStore(storage),
    system: { get: () => 'light', subscribe: () => () => {} },
  });
}

type User = ReturnType<typeof userEvent.setup>;
const filterIcon = () => screen.queryByRole('button', { name: /^Filtr: / });
const settingsIcon = () => screen.getByRole('button', { name: 'Ustawienia i dane' });
const panel = (name: string) => screen.queryByRole('dialog', { name });

async function openFilter(user: User) {
  if (panel('Filtr statusu') === null) await user.click(filterIcon()!);
}

async function chooseFilter(user: User, name: string) {
  await openFilter(user);
  await user.click(screen.getByRole('button', { name }));
}

async function openSettings(user: User) {
  if (panel('Ustawienia i dane') === null) await user.click(settingsIcon());
}

describe('App', () => {
  it('renders the title and one card per project in board order', () => {
    render(
      <App
        service={makeService(createMemoryStorage())}
        github={idleGithub()}
        theme={lightTheme()}
      />,
    );
    expect(screen.getByRole('heading', { level: 1, name: 'Consol' })).toBeDefined();
    const names = screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    expect(names).toEqual(['Consol', 'Kapitał i budżet', 'Menu', 'Ideas', 'Learnter']);
  });

  it('shows an error instead of the board when stored data is corrupt', () => {
    render(
      <App
        service={makeService(createMemoryStorage({ [STORAGE_KEY]: '{' }))}
        github={idleGithub()}
        theme={lightTheme()}
      />,
    );
    expect(screen.getByRole('alert').textContent).toContain(
      'Nie udało się odczytać zapisanych danych',
    );
    expect(screen.queryAllByRole('heading', { level: 2 })).toHaveLength(0);
  });

  it('keeps an edit after a simulated reload', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);

    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    const form = screen.getByRole('form', { name: 'Edycja: Menu' });
    await user.clear(within(form).getByLabelText('Etap'));
    await user.type(within(form).getByLabelText('Etap'), 'T27 — ilości na karcie');
    await user.click(within(form).getByRole('button', { name: 'Zapisz' }));
    expect(screen.getByText('T27 — ilości na karcie')).toBeDefined();

    cleanup();
    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
    expect(screen.getByText('T27 — ilości na karcie')).toBeDefined();
  });

  it('adds an idea that survives a simulated reload', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
    await user.type(screen.getByLabelText('Nowy projekt'), 'Nowy pomysł{Enter}');

    expect(screen.getByRole('status').textContent).toBe('Dodano projekt „Nowy pomysł”.');
    const names = () => screen.getAllByRole('heading', { level: 2 }).map((h) => h.textContent);
    const expected = ['Consol', 'Kapitał i budżet', 'Menu', 'Nowy pomysł', 'Ideas', 'Learnter'];
    expect(names()).toEqual(expected);
    const card = screen.getByRole('article', { name: 'Nowy pomysł' });
    expect(within(card).getByText('pomysł')).toBeDefined();

    cleanup();
    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
    expect(names()).toEqual(expected);
  });

  it('removes a project after confirmation and moves focus to main', async () => {
    const user = userEvent.setup();
    render(
      <App
        service={makeService(createMemoryStorage())}
        github={idleGithub()}
        theme={lightTheme()}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Usuń Menu' }));
    await user.click(screen.getByRole('button', { name: 'Usuń projekt' }));
    expect(screen.queryByRole('article', { name: 'Menu' })).toBeNull();
    expect(screen.getByRole('status').textContent).toBe('Usunięto projekt „Menu”.');
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('shows a hint and the add form on an empty board', () => {
    const raw = JSON.stringify({ version: 1, projects: [] });
    render(
      <App
        service={makeService(createMemoryStorage({ [STORAGE_KEY]: raw }))}
        github={idleGithub()}
        theme={lightTheme()}
      />,
    );
    expect(screen.getByText('Brak projektów. Wpisz nazwę powyżej i wybierz plus.')).toBeDefined();
    expect(screen.getByRole('form', { name: 'Dodaj projekt' })).toBeDefined();
  });

  it('keeps text typed in an open edit form when another window saves', async () => {
    const user = userEvent.setup();
    const storage = createMemoryStorage();
    const service = makeService(storage);
    const other = makeService(storage);
    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    await user.clear(screen.getByLabelText('Etap'));
    await user.type(screen.getByLabelText('Etap'), 'W trakcie pisania');

    const ideas = seedProjects.find((p) => p.id === 'ideas')!;
    other.updateProject('ideas', { ...toEditInput(ideas), stage: 'T17 z innego okna' });
    act(() => service.refresh());

    expect(screen.getByText('T17 z innego okna')).toBeDefined();
    expect(screen.getByLabelText<HTMLInputElement>('Etap').value).toBe('W trakcie pisania');
  });
});

describe('App — status filter', () => {
  const names = () => screen.queryAllByRole('heading', { level: 2 }).map((h) => h.textContent);
  const button = (name: string) => screen.getByRole('button', { name });
  const selected = () => filterIcon()?.getAttribute('aria-label');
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
    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
    return { user: userEvent.setup(), storage, service, other };
  }

  async function typeStage(user: ReturnType<typeof userEvent.setup>) {
    await user.click(button('Edytuj Menu'));
    await user.clear(stage());
    await user.type(stage(), 'Niezapisane');
  }

  it('filters the board and starts from all after a remount', async () => {
    const { user, service } = setup();
    await chooseFilter(user, 'Aktywne 2');
    expect(names()).toEqual(['Consol', 'Kapitał i budżet']);
    expect(document.activeElement).toBe(filterIcon());
    cleanup();
    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
    expect(selected()).toBe('Filtr: Wszystkie, projekty: 5');
    expect(names()).toHaveLength(5);
  });

  it('offers to show all projects when nothing matches', async () => {
    const { user } = setup();
    await chooseFilter(user, 'Pomysły 0');
    expect(screen.getByText('Brak projektów w filtrze „Pomysły”.')).toBeDefined();
    await user.click(button('Pokaż wszystkie'));
    expect(names()).toHaveLength(5);
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('hides the filter on an empty board and on a read error', () => {
    setup([]);
    expect(filterIcon()).toBeNull();
    cleanup();
    render(
      <App
        service={makeService(createMemoryStorage({ [STORAGE_KEY]: '{' }))}
        github={idleGithub()}
        theme={lightTheme()}
      />,
    );
    expect(filterIcon()).toBeNull();
  });

  it.each([
    ['Aktywne 2', 'Filtr: Wszystkie, projekty: 6'],
    ['Pomysły 0', 'Filtr: Pomysły, projekty: 1'],
  ])('shows a project added under the filter %s', async (filter, expected) => {
    const { user } = setup();
    await chooseFilter(user, filter);
    await user.type(screen.getByLabelText('Nowy projekt'), 'Nowy{Enter}');
    expect(selected()).toBe(expected);
    expect(names()).toContain('Nowy');
    expect(status()).toBe('Dodano projekt „Nowy”.');
  });

  it('explains why a saved card leaves the filter', async () => {
    const { user } = setup();
    await chooseFilter(user, 'Prawie gotowe 1');
    await user.click(button('Edytuj Menu'));
    await user.selectOptions(screen.getByLabelText('Status'), 'zakończony');
    await user.click(button('Zapisz'));
    expect(names()).toEqual([]);
    expect(status()).toBe('Zapisano „Menu”. Karta jest poza filtrem „Prawie gotowe”.');
    expect(document.activeElement).toBe(screen.getByRole('main'));
    expect(selected()).toBe('Filtr: Prawie gotowe, projekty: 0');
    await chooseFilter(user, 'Zakończone 3');
    expect(status()).toBe('');
    expect(names()).toContain('Menu');
  });

  it('keeps focus on the card when it still matches after saving', async () => {
    const { user } = setup();
    await chooseFilter(user, 'Prawie gotowe 1');
    await user.click(button('Edytuj Menu'));
    await user.click(button('Zapisz'));
    expect(status()).toBe('');
    expect(document.activeElement).toBe(button('Edytuj Menu'));
  });

  it('keeps an open form when the filter changes, until it is closed', async () => {
    const { user } = setup();
    await typeStage(user);
    await chooseFilter(user, 'Aktywne 2');
    expect(names()).toEqual(['Consol', 'Kapitał i budżet', 'Menu']);
    expect(stage().value).toBe('Niezapisane');
    await user.click(button('Anuluj'));
    expect(names()).toEqual(['Consol', 'Kapitał i budżet']);
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('keeps an open form when another window moves the project out of the filter', async () => {
    const { user, service, other } = setup();
    await chooseFilter(user, 'Prawie gotowe 1');
    await typeStage(user);
    other.updateProject('menu', { ...toEditInput(menu), status: 'done' });
    act(() => service.refresh());
    expect(selected()).toBe('Filtr: Prawie gotowe, projekty: 0');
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
    expect(selected()).toBe('Filtr: Wszystkie, projekty: 4');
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
    await chooseFilter(user, 'Aktywne 2');
    expect(names()).toEqual(['Consol', 'Kapitał i budżet']);
  });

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
});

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
    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
    return { user: userEvent.setup(), storage, service, other };
  }

  async function chooseBackup(user: ReturnType<typeof userEvent.setup>) {
    const file = new File([serializeBackup(imported, 1000)], 'kopia.json');
    await openSettings(user);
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
    await openSettings(user);
    await user.click(button('Eksportuj kopię'));
    expect(downloadTextFile).toHaveBeenCalledTimes(1);
    const [fileName, text] = vi.mocked(downloadTextFile).mock.calls[0]!;
    expect(fileName).toBe('consol-kopia-2026-12-20.json');
    expect(parseBackup(text)).toMatchObject({ ok: true, backup: { projects: seedProjects } });
    expect(status()).toBe('Przygotowano plik „consol-kopia-2026-12-20.json”.');
  });

  it('replaces the board, resets the filter and survives a remount', async () => {
    const { user, storage } = setup();
    await chooseFilter(user, 'Aktywne 2');
    await chooseBackup(user);
    await user.click(button('Zastąp projekty'));
    expect(names()).toEqual(['Menu', 'Ideas']);
    expect(filterIcon()?.getAttribute('aria-label')).toBe('Filtr: Wszystkie, projekty: 2');
    expect(panel('Ustawienia i dane')).toBeNull();
    expect(status()).toBe('Zaimportowano kopię. Liczba projektów: 2.');
    expect(document.activeElement).toBe(screen.getByRole('main'));
    cleanup();
    render(<App service={makeService(storage)} github={idleGithub()} theme={lightTheme()} />);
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
    await chooseBackup(user);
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

describe('App — messages and focus after T05', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const status = () => screen.getByRole('status').textContent;

  it('clears the old message when a bad file is chosen', async () => {
    const user = userEvent.setup();
    render(
      <App
        service={makeService(createMemoryStorage())}
        github={idleGithub()}
        theme={lightTheme()}
      />,
    );
    await openSettings(user);
    await user.upload(
      screen.getByLabelText('Plik kopii'),
      new File([serializeBackup(seedProjects, 1000)], 'kopia.json'),
    );
    await user.click(await screen.findByRole('button', { name: 'Zastąp projekty' }));
    expect(status()).toBe('Zaimportowano kopię. Liczba projektów: 5.');
    await openSettings(user);
    await user.upload(screen.getByLabelText('Plik kopii'), new File(['{'], 'zly.json'));
    expect((await screen.findByRole('alert')).textContent).toBe('To nie jest plik kopii Consola.');
    expect(status()).toBe('');
  });

  it('keeps focus on the export button when another window breaks the data', async () => {
    const storage = createMemoryStorage();
    const service = makeService(storage);
    render(<App service={service} github={idleGithub()} theme={lightTheme()} />);
    await openSettings(userEvent.setup());
    const exportButton = button('Eksportuj kopię');
    exportButton.focus();
    storage.setItem(STORAGE_KEY, '{');
    act(() => service.refresh());
    expect(button('Eksportuj kopię')).toBe(exportButton);
    expect(document.activeElement).toBe(exportButton);
    expect(exportButton.getAttribute('aria-disabled')).toBe('true');
  });
});

describe('App — GitHub', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const status = () => screen.getByRole('status').textContent;
  const refresh = 'Odśwież dane z GitHuba';
  const consol = seedProjects.find((p) => p.id === 'consol')!;
  const idea: Project = {
    ...consol,
    id: 'pomysl',
    name: 'Pomysł',
    links: { repo: null, pr: null, deploy: null },
  };

  function setup(raw = JSON.stringify({ version: 1, projects: [consol, idea] })) {
    const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
    let reply: GithubFetchResult = {
      ok: true,
      snapshot: {
        fetchedAt: 1000,
        commits: [],
        pulls: [{ number: 12, title: 'Spec T06', draft: false, ci: 'passed' }],
        morePulls: false,
      },
    };
    const fetchSnapshot = vi.fn<(ref: RepoRef) => Promise<GithubFetchResult>>(() =>
      Promise.resolve(reply),
    );
    const github = createGithubService({
      client: { fetchSnapshot },
      cache: createGithubCache(storage),
      now: () => 1000,
    });
    render(
      <StrictMode>
        <App service={makeService(storage)} github={github} theme={lightTheme()} />
      </StrictMode>,
    );
    return {
      user: userEvent.setup(),
      storage,
      raw,
      asked: () => fetchSnapshot.mock.calls.map(([ref]) => ref.name),
      setReply: (next: GithubFetchResult) => (reply = next),
    };
  }

  it('fetches missing data once on open, silently, only for GitHub repos', async () => {
    const { asked } = setup();
    const card = within(screen.getByRole('article', { name: 'Consol' }));
    expect(await card.findByRole('link', { name: '#12 Spec T06' })).toBeDefined();
    expect(asked()).toEqual(['Consol']);
    expect(status()).toBe('');
    const other = within(screen.getByRole('article', { name: 'Pomysł' }));
    expect(other.queryByRole('heading', { name: 'GitHub' })).toBeNull();
  });

  it('fetches a repo added in the edit form', async () => {
    const { user, asked } = setup();
    await screen.findByRole('link', { name: '#12 Spec T06' });
    await user.click(button('Edytuj Pomysł'));
    await user.type(screen.getByLabelText(/repo/i), 'https://github.com/KokkerStar/Menu');
    await user.click(button('Zapisz'));
    expect(await screen.findAllByRole('link', { name: '#12 Spec T06' })).toHaveLength(2);
    expect(asked()).toEqual(['Consol', 'Menu']);
  });

  it.each<[GithubFetchResult | null, string]>([
    [null, 'Odświeżono dane z GitHuba.'],
    [
      { ok: false, reason: 'notFound' },
      'Nie udało się odświeżyć danych z GitHuba. Pokazuję ostatnio pobrane dane.',
    ],
    [
      { ok: false, reason: 'network' },
      'Brak połączenia z GitHubem. Pokazuję ostatnio pobrane dane.',
    ],
    [
      { ok: false, reason: 'rateLimited', until: 5000 },
      'GitHub ograniczył liczbę zapytań. Pokazuję ostatnio pobrane dane.',
    ],
  ])('refreshes on demand and reports the result (%j)', async (reply, message) => {
    const { user, storage, raw, asked, setReply } = setup();
    await screen.findByRole('link', { name: '#12 Spec T06' });
    if (reply) setReply(reply);
    await user.click(await screen.findByRole('button', { name: refresh }));
    await screen.findByText(message);
    expect(status()).toBe(message);
    expect(asked()).toEqual(['Consol', 'Consol']);
    expect(document.activeElement).toBe(button(refresh));
    expect(screen.getByRole('link', { name: '#12 Spec T06' })).toBeDefined();
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
    await openSettings(user);
    await user.click(button('Eksportuj kopię'));
    expect(vi.mocked(downloadTextFile).mock.calls[0]![1]).not.toContain('Spec T06');
  });

  it('hides the refresh button without repos and on a read error', () => {
    const anyRefresh = () => screen.queryByRole('button', { name: /GitHuba|Pobieram/ });
    setup(JSON.stringify({ version: 1, projects: [idea] }));
    expect(anyRefresh()).toBeNull();
    cleanup();
    const { asked } = setup('{');
    expect(anyRefresh()).toBeNull();
    expect(asked()).toEqual([]);
  });

  it('says that a refresh is running until the result comes', async () => {
    let answer: (result: GithubFetchResult) => void = () => {};
    const github = createGithubService({
      client: { fetchSnapshot: () => new Promise((resolve) => (answer = resolve)) },
      cache: createGithubCache(createMemoryStorage()),
      now: () => 1000,
    });
    const raw = JSON.stringify({ version: 1, projects: [consol] });
    const service = makeService(createMemoryStorage({ [STORAGE_KEY]: raw }));
    render(<App service={service} github={github} theme={lightTheme()} />);
    const snapshot = { fetchedAt: 1000, commits: [], pulls: [], morePulls: false };
    expect(button('Pobieram dane…')).toBeDefined();
    expect(status()).toBe('');
    await act(async () => answer({ ok: true, snapshot }));
    expect(status()).toBe('');

    await userEvent.setup().click(button(refresh));
    expect(status()).toBe('Pobieram dane z GitHuba…');
    await act(async () => answer({ ok: true, snapshot }));
    expect(status()).toBe('Odświeżono dane z GitHuba.');
  });

  it('keeps a newer message when the refresh result comes', async () => {
    const answers: ((result: GithubFetchResult) => void)[] = [];
    const github = createGithubService({
      client: { fetchSnapshot: () => new Promise((resolve) => answers.push(resolve)) },
      cache: createGithubCache(createMemoryStorage()),
      now: () => 1000,
    });
    const raw = JSON.stringify({ version: 1, projects: [consol] });
    const service = makeService(createMemoryStorage({ [STORAGE_KEY]: raw }));
    render(<App service={service} github={github} theme={lightTheme()} />);
    const snapshot = { fetchedAt: 1000, commits: [], pulls: [], morePulls: false };
    await act(async () => answers[0]!({ ok: true, snapshot }));

    const user = userEvent.setup();
    await user.click(button(refresh));
    await user.type(screen.getByLabelText('Nowy projekt'), 'Nowy{Enter}');
    await act(async () => answers[1]!({ ok: true, snapshot }));
    expect(button(refresh)).toBeDefined();
    expect(status()).toBe('Dodano projekt „Nowy”.');
  });

  it('shows the limit on the main screen only while a repo is on the board', () => {
    const blockedUntil = Date.now() + 600_000;
    const cache = createGithubCache(createMemoryStorage());
    cache.save({ blockedUntil, snapshots: new Map() });
    const github = createGithubService({
      client: { fetchSnapshot: () => new Promise(() => {}) },
      cache,
      now: () => Date.now(),
    });
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, projects: [consol] }),
    });
    const service = makeService(storage);
    render(<App service={service} github={github} theme={lightTheme()} />);
    const limit = () => screen.queryByText(/^Limit zapytań GitHuba/);
    expect(screen.queryByRole('dialog')).toBeNull();
    expect(limit()).not.toBeNull();
    for (const raw of [JSON.stringify({ version: 1, projects: [idea] }), '{']) {
      storage.setItem(STORAGE_KEY, raw);
      act(() => service.refresh());
      expect(limit()).toBeNull();
    }
  });
});

describe('App — GitHub messages and focus after T06', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const refresh = 'Odśwież dane z GitHuba';
  const consol = seedProjects.find((p) => p.id === 'consol')!;
  const menu = seedProjects.find((p) => p.id === 'menu')!;

  it('counts failed repos only when some data was refreshed', async () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, projects: [consol, menu] }),
    });
    const github = createGithubService({
      client: {
        fetchSnapshot: async (ref) =>
          ref.name === 'Menu'
            ? { ok: false, reason: 'notFound' }
            : { ok: true, snapshot: { fetchedAt: 1000, commits: [], pulls: [], morePulls: false } },
      },
      cache: createGithubCache(createMemoryStorage()),
      now: () => 1000,
    });
    render(<App service={makeService(storage)} github={github} theme={lightTheme()} />);
    const user = userEvent.setup();
    await user.click(await screen.findByRole('button', { name: refresh }));
    expect(await screen.findByText('Odświeżono dane z GitHuba. Repo z błędem: 1.')).toBeDefined();
  });

  const noRepo = { ...consol, links: { ...consol.links, repo: null } };
  it.each([
    ['breaks the data', '{'],
    ['removes the last repo', JSON.stringify({ version: 1, projects: [noRepo] })],
  ])('moves focus to main when another window %s and keeps the settings open', async (_, raw) => {
    const storage = createMemoryStorage();
    const service = makeService(storage);
    const github = createGithubService({
      client: { fetchSnapshot: () => new Promise(() => {}) },
      cache: createGithubCache(createMemoryStorage()),
      now: () => 1000,
    });
    render(
      <StrictMode>
        <App service={service} github={github} theme={lightTheme()} />
      </StrictMode>,
    );
    const update = (text: string) => {
      storage.setItem(STORAGE_KEY, text);
      act(() => service.refresh());
    };

    button('Pobieram dane…').focus();
    update(raw);
    expect(document.activeElement).toBe(screen.getByRole('main'));

    update(JSON.stringify({ version: 1, projects: [consol] }));
    await openSettings(userEvent.setup());
    button('Eksportuj kopię').focus();
    update(raw);
    expect(document.activeElement).toBe(button('Eksportuj kopię'));
  });
});

describe('App — role prompts', () => {
  const consol = seedProjects.find((p) => p.id === 'consol')!;
  const idea: Project = {
    ...consol,
    id: 'pomysl',
    name: 'Pomysł',
    links: { repo: null, pr: null, deploy: null },
  };
  const prompts = (name: string) =>
    within(screen.getByRole('article', { name }))
      .queryAllByRole('button', { name: /kopiuj prompt/ })
      .map((b) => b.textContent);

  it('offers prompts only for GitHub repos and follows the open PR', async () => {
    const raw = JSON.stringify({ version: 1, projects: [consol, idea] });
    const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
    let answer: (result: GithubFetchResult) => void = () => {};
    const github = createGithubService({
      client: { fetchSnapshot: () => new Promise((resolve) => (answer = resolve)) },
      cache: createGithubCache(createMemoryStorage()),
      now: () => 1000,
    });
    const user = userEvent.setup();
    render(<App service={makeService(storage)} github={github} theme={lightTheme()} />);
    expect(prompts('Consol')).toEqual(['Architekt', 'Budowniczy', 'Review']);
    expect(prompts('Pomysł')).toEqual([]);

    const review = screen.getByRole('button', { name: 'Review: kopiuj prompt, Consol' });
    review.focus();
    const pulls = [{ number: 12, title: 'Obcy tytuł', draft: false, ci: null }];
    await act(async () =>
      answer({ ok: true, snapshot: { fetchedAt: 1000, commits: [], pulls, morePulls: false } }),
    );
    expect(prompts('Consol')).toEqual(['Architekt', 'Budowniczy', 'Review PR #12']);
    expect(document.activeElement).toBe(review);

    await user.click(review);
    expect(await screen.findByText('Skopiowano prompt: Review PR #12.')).toBeDefined();
    const copied = await navigator.clipboard.readText();
    expect(copied).toContain('https://github.com/KokkerStar/Consol/pull/12');
    expect(copied).not.toContain('Obcy tytuł');
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);

    await user.click(screen.getByRole('button', { name: 'Edytuj Consol' }));
    expect(prompts('Consol')).toEqual([]);
  });
});

describe('App — icon toolbar and theme', () => {
  const button = (name: string) => screen.getByRole('button', { name });
  const seedRaw = JSON.stringify({ version: 1, projects: seedProjects });

  function setup() {
    const storage = createMemoryStorage({ [STORAGE_KEY]: seedRaw });
    const service = makeService(storage);
    render(
      <StrictMode>
        <App service={service} github={idleGithub()} theme={lightTheme(storage)} />
      </StrictMode>,
    );
    return { user: userEvent.setup(), storage, service };
  }

  it('keeps the tools out of the page until a panel is opened', async () => {
    const { user } = setup();
    const tools = () => [
      screen.queryByRole('group', { name: 'Filtr statusu' }),
      screen.queryByRole('button', { name: 'Eksportuj kopię' }),
      screen.queryByRole('button', { name: 'Importuj kopię' }),
    ];
    expect(tools()).toEqual([null, null, null]);
    await openSettings(user);
    expect(tools().map((tool) => tool !== null)).toEqual([false, true, true]);
    await openFilter(user);
    expect(tools().map((tool) => tool !== null)).toEqual([true, false, false]);
    expect(button('Wszystkie 5').getAttribute('aria-pressed')).toBe('true');
  });

  it('names the selected filter above the board and clears it', async () => {
    const { user } = setup();
    expect(screen.queryByText(/^Filtr: /)).toBeNull();
    await chooseFilter(user, 'Aktywne 2');
    expect(panel('Filtr statusu')).toBeNull();
    expect(screen.getByText('Filtr: Aktywne')).toBeDefined();
    expect(filterIcon()!.textContent).toBe('2');
    await user.click(button('Wyczyść filtr'));
    expect(screen.queryByText(/^Filtr: /)).toBeNull();
    expect(screen.getAllByRole('article')).toHaveLength(5);
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('closes the import preview first and the panel second on Escape', async () => {
    const { user, storage } = setup();
    await openSettings(user);
    const file = new File([serializeBackup([], 1000)], 'kopia.json');
    await user.upload(screen.getByLabelText('Plik kopii'), file);
    await screen.findByRole('button', { name: 'Zastąp projekty' });
    await user.keyboard('{Escape}');
    expect(screen.queryByRole('button', { name: 'Zastąp projekty' })).toBeNull();
    expect(document.activeElement).toBe(button('Importuj kopię'));
    await user.keyboard('{Escape}');
    expect(panel('Ustawienia i dane')).toBeNull();
    expect(document.activeElement).toBe(settingsIcon());
    expect(storage.getItem(STORAGE_KEY)).toBe(seedRaw);
  });

  it('moves focus to main when another window breaks the data under the filter panel', async () => {
    const { user, storage, service } = setup();
    await openFilter(user);
    storage.setItem(STORAGE_KEY, '{');
    act(() => service.refresh());
    expect(filterIcon()).toBeNull();
    expect(screen.getByRole('alert').textContent).toContain('otwórz „Ustawienia i dane”');
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it.each([
    ['Wyczyść filtr', 'Aktywne 2', []],
    ['Pokaż wszystkie', 'Pomysły 0', [{ ...seedProjects[0]!, status: 'idea' as const }]],
  ])('moves focus to main when another window hides „%s”', async (name, filter, projects) => {
    const { user, storage, service } = setup();
    await chooseFilter(user, filter);
    button(name).focus();
    storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, projects }));
    act(() => service.refresh());
    expect(screen.queryByRole('button', { name })).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('moves focus to main when another window breaks the data under the add form', () => {
    const { storage, service } = setup();
    screen.getByLabelText('Nowy projekt').focus();
    storage.setItem(STORAGE_KEY, '{');
    act(() => service.refresh());
    expect(document.activeElement).toBe(screen.getByRole('main'));
  });

  it('switches the theme without touching the projects', async () => {
    const { user, storage } = setup();
    expect(button('Jasny motyw').getAttribute('aria-pressed')).toBe('true');
    await user.click(button('Ciemny motyw'));
    expect(button('Ciemny motyw').getAttribute('aria-pressed')).toBe('true');
    expect(button('Jasny motyw').getAttribute('aria-pressed')).toBe('false');
    expect(storage.getItem(THEME_KEY)).toBe('dark');
    expect(storage.getItem(STORAGE_KEY)).toBe(seedRaw);
  });
});
