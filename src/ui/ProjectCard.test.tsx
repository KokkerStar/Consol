// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, describe, expect, it, vi } from 'vitest';
import type { RemoveResult, UpdateResult } from '../app/projectService';
import type { Project } from '../domain/project';
import { ProjectCard } from './ProjectCard';

afterEach(cleanup);

const okSave = (): UpdateResult => ({ ok: true });
const okRemove = (): RemoveResult => ({ ok: true });
const noop = () => {};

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
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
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
    render(
      <ProjectCard
        project={makeProject({ recentChanges })}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
    expect(screen.getByText('najnowsza')).toBeDefined();
    expect(screen.getByText('druga')).toBeDefined();
    expect(screen.queryByText('najstarsza')).toBeNull();
  });

  it('shows a dash for an empty stage', () => {
    render(
      <ProjectCard
        project={makeProject({ stage: '' })}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
    expect(screen.getByText('—')).toBeDefined();
  });

  it('renders only safe links, opening in a new tab', () => {
    const links = { repo: 'https://github.com/KokkerStar/Menu', pr: 'http://x', deploy: null };
    render(
      <ProjectCard
        project={makeProject({ links })}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
    const repo = screen.getByRole('link', { name: 'Repo' });
    expect(repo.getAttribute('href')).toBe('https://github.com/KokkerStar/Menu');
    expect(repo.getAttribute('target')).toBe('_blank');
    expect(repo.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'PR' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Wdrożenie' })).toBeNull();
  });

  it('shows notes only when they are not empty', () => {
    render(
      <ProjectCard
        project={makeProject({ notes: 'Pamiętaj o T27' })}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
    expect(screen.getByText('Notatki')).toBeDefined();
    expect(screen.getByText('Pamiętaj o T27')).toBeDefined();
    cleanup();
    render(
      <ProjectCard
        project={makeProject({ notes: '' })}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
    expect(screen.queryByText('Notatki')).toBeNull();
  });

  it('names the recent changes region by its heading', () => {
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
    expect(screen.getByRole('region', { name: 'Ostatnie zmiany' })).toBeDefined();
  });

  it('opens the edit form with focus on status and current values', async () => {
    const user = userEvent.setup();
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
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
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={onSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    await close(user);
    expect(onSave).not.toHaveBeenCalled();
    expect(screen.queryByRole('form')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edytuj Menu' }));
  });

  it('returns to the view with focus on Edytuj after a successful save', async () => {
    const user = userEvent.setup();
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={noop}
      />,
    );
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    await user.click(screen.getByRole('button', { name: 'Zapisz' }));
    expect(screen.queryByRole('form')).toBeNull();
    expect(document.activeElement).toBe(screen.getByRole('button', { name: 'Edytuj Menu' }));
  });

  it('asks before removing, with focus on Anuluj', async () => {
    const user = userEvent.setup();
    const onRemove = vi.fn(okRemove);
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={onRemove}
        onEditingChange={noop}
      />,
    );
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
      render(
        <ProjectCard
          project={makeProject()}
          removed={false}
          onSave={okSave}
          onRemove={onRemove}
          onEditingChange={noop}
        />,
      );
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
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={onRemove}
        onEditingChange={noop}
      />,
    );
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
        <ProjectCard
          project={makeProject()}
          removed={false}
          onSave={okSave}
          onRemove={okRemove}
          onEditingChange={noop}
        />
        <ProjectCard
          project={makeProject({ id: 'menu-changes', name: 'Menu changes' })}
          removed={false}
          onSave={okSave}
          onRemove={okRemove}
          onEditingChange={noop}
        />
      </>,
    );
    const ids = screen.getAllByRole('heading').map((heading) => heading.id);
    expect(new Set(ids).size).toBe(ids.length);
  });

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

  it('shows extra content in the view and hides it while editing', async () => {
    const user = userEvent.setup();
    render(
      <ProjectCard
        project={makeProject()}
        removed={false}
        onSave={okSave}
        onRemove={okRemove}
        onEditingChange={() => {}}
      >
        <p>Dodatek</p>
      </ProjectCard>,
    );
    expect(screen.getByText('Dodatek')).toBeDefined();
    await user.click(screen.getByRole('button', { name: 'Edytuj Menu' }));
    expect(screen.queryByText('Dodatek')).toBeNull();
  });
});
