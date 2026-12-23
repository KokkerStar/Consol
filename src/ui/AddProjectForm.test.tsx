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
