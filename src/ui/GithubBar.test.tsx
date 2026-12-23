// @vitest-environment jsdom
import { act, cleanup, render, screen } from '@testing-library/react';
import { StrictMode } from 'react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { GithubBar } from './GithubBar';

const NOW = new Date(2026, 11, 23, 14, 0).getTime();
const MINUTE = 60_000;

beforeEach(() => {
  vi.useFakeTimers();
  vi.setSystemTime(NOW);
});

afterEach(() => {
  cleanup();
  vi.useRealTimers();
});

describe('GithubBar — rate limit', () => {
  const bar = (blockedUntil: number | null) => (
    <StrictMode>
      <GithubBar loading={false} blockedUntil={blockedUntil} onRefresh={() => {}} />
    </StrictMode>
  );
  const limit = () => screen.queryByText(/Limit zapytań GitHuba/)?.textContent ?? null;
  const advance = (ms: number) => act(() => vi.advanceTimersByTime(ms));

  it('shows the limit only until it ends', () => {
    render(bar(NOW + 5 * MINUTE));
    expect(limit()).toBe('Limit zapytań GitHuba. Kolejna próba możliwa po 14:05.');
    advance(5 * MINUTE - 1);
    expect(limit()).not.toBeNull();
    advance(1);
    expect(limit()).toBeNull();
    expect(vi.getTimerCount()).toBe(0);
  });

  it('never shows a limit that is already over', () => {
    render(bar(NOW));
    expect(limit()).toBeNull();
  });

  it('shows a new limit after an old one', () => {
    const { rerender } = render(bar(NOW + MINUTE));
    advance(MINUTE);
    expect(limit()).toBeNull();
    rerender(bar(NOW + 3 * MINUTE));
    expect(limit()).toBe('Limit zapytań GitHuba. Kolejna próba możliwa po 14:03.');
    advance(2 * MINUTE);
    expect(limit()).toBeNull();
  });

  it('follows a limit moved by another window', () => {
    const { rerender } = render(bar(NOW + MINUTE));
    rerender(bar(NOW + 2 * MINUTE));
    advance(MINUTE);
    expect(limit()).toBe('Limit zapytań GitHuba. Kolejna próba możliwa po 14:02.');
    rerender(bar(null));
    expect(limit()).toBeNull();
  });
});
