// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { GithubSnapshot } from '../domain/github';
import { GithubSection } from './GithubSection';

afterEach(cleanup);

const repo = { owner: 'KokkerStar', name: 'Consol' };
const sha = 'a'.repeat(40);
const date = new Date(2026, 11, 23, 22, 5).getTime();
const snapshot: GithubSnapshot = {
  fetchedAt: date,
  commits: [{ sha, title: 'feat: kopia (#11)', date, ci: 'failed' }],
  pulls: [
    { number: 13, title: 'T06', draft: true, ci: 'running' },
    { number: 12, title: 'Spec', draft: false, ci: 'passed' },
  ],
  morePulls: true,
};
const text = () => screen.getByRole('region', { name: 'GitHub' }).textContent;

describe('GithubSection', () => {
  it('links pull requests and commits and names their CI result', () => {
    render(<GithubSection repo={repo} entry={{ snapshot, error: null }} />);
    const links = screen.getAllByRole<HTMLAnchorElement>('link');
    expect(links.map((link) => [link.textContent, link.href])).toEqual([
      ['#13 T06', 'https://github.com/KokkerStar/Consol/pull/13'],
      ['#12 Spec', 'https://github.com/KokkerStar/Consol/pull/12'],
      ['Wszystkie PR-y', 'https://github.com/KokkerStar/Consol/pulls'],
      ['feat: kopia (#11)', `https://github.com/KokkerStar/Consol/commit/${sha}`],
    ]);
    for (const link of links) {
      expect(link.target).toBe('_blank');
      expect(link.rel).toBe('noopener noreferrer');
    }
    const items = screen.getAllByRole('listitem').map((item) => item.textContent);
    expect(items[0]).toMatch(/szkic.*CI w toku/);
    expect(items[1]).toContain('CI OK');
    expect(items[1]).not.toContain('szkic');
    expect(items[2]).toContain('2026-12-23');
    expect(items[2]).toContain('CI: błąd');
    expect(text()).toContain('Stan z 2026-12-23 22:05');
  });

  it('describes an empty repo', () => {
    const empty = { ...snapshot, commits: [], pulls: [], morePulls: false };
    render(<GithubSection repo={repo} entry={{ snapshot: empty, error: null }} />);
    expect(text()).toContain('Brak otwartych PR-ów');
    expect(text()).toContain('Brak commitów');
    expect(screen.queryByRole('link')).toBeNull();
  });

  it('says when nothing has been fetched yet', () => {
    render(<GithubSection repo={repo} entry={null} />);
    expect(text()).toContain('Brak pobranych danych.');
  });

  it.each([
    ['notFound', 'Nie znaleziono repo. Jest prywatne albo adres jest błędny.'],
    ['network', 'Brak połączenia z GitHubem.'],
    ['failed', 'GitHub zwrócił błąd. Spróbuj ponownie później.'],
  ] as const)('shows %s with and without older data', (error, message) => {
    const { rerender } = render(<GithubSection repo={repo} entry={{ snapshot, error }} />);
    expect(text()).toContain(message);
    expect(text()).toContain('Stan z 2026-12-23 22:05');
    rerender(<GithubSection repo={repo} entry={{ snapshot: null, error }} />);
    expect(text()).toContain(message);
    expect(text()).not.toContain('Brak pobranych danych.');
  });
});
