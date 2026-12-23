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
