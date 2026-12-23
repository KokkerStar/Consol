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
