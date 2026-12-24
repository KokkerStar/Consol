// @vitest-environment jsdom
import { cleanup, render, screen, within } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { ThemeToggle } from './ThemeToggle';

afterEach(cleanup);

it('marks the current theme and reports every choice', async () => {
  const user = userEvent.setup();
  const onChange = vi.fn();
  render(<ThemeToggle theme="dark" onChange={onChange} />);
  const group = within(screen.getByRole('group', { name: 'Motyw' }));
  const light = group.getByRole('button', { name: 'Jasny motyw' });
  const dark = group.getByRole('button', { name: 'Ciemny motyw' });
  expect([light, dark].map((b) => b.getAttribute('aria-pressed'))).toEqual(['false', 'true']);
  await user.click(light);
  await user.click(dark);
  expect(onChange.mock.calls).toEqual([['light'], ['dark']]);
});
