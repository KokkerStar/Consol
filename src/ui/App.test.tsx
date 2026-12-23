// @vitest-environment jsdom
import { act, cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it } from 'vitest';
import { createProjectService } from '../app/projectService';
import { toEditInput } from '../domain/projectEdit';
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
});
