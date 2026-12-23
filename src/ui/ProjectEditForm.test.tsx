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
