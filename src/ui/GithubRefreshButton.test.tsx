// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import { afterEach, expect, it, vi } from 'vitest';
import { GithubRefreshButton } from './GithubRefreshButton';

afterEach(cleanup);

it('ignores clicks while loading and keeps focus through the whole refresh', async () => {
  const user = userEvent.setup();
  const onRefresh = vi.fn();
  const { rerender } = render(<GithubRefreshButton loading={false} onRefresh={onRefresh} />);
  const button = screen.getByRole('button', { name: 'Odśwież dane z GitHuba' });
  expect(button.getAttribute('aria-disabled')).toBeNull();
  await user.click(button);
  expect(onRefresh).toHaveBeenCalledTimes(1);

  rerender(<GithubRefreshButton loading onRefresh={onRefresh} />);
  expect(screen.getByRole('button', { name: 'Pobieram dane…' })).toBe(button);
  expect(button.getAttribute('aria-disabled')).toBe('true');
  await user.click(button);
  expect(onRefresh).toHaveBeenCalledTimes(1);
  expect(document.activeElement).toBe(button);

  rerender(<GithubRefreshButton loading={false} onRefresh={onRefresh} />);
  expect(screen.getByRole('button', { name: 'Odśwież dane z GitHuba' })).toBe(button);
  expect(document.activeElement).toBe(button);
});
