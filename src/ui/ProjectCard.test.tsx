// @vitest-environment jsdom
import { cleanup, render, screen } from '@testing-library/react';
import { afterEach, describe, expect, it } from 'vitest';
import type { Project } from '../domain/project';
import { ProjectCard } from './ProjectCard';

afterEach(cleanup);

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
    render(<ProjectCard project={makeProject()} />);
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
    render(<ProjectCard project={makeProject({ recentChanges })} />);
    expect(screen.getByText('najnowsza')).toBeDefined();
    expect(screen.getByText('druga')).toBeDefined();
    expect(screen.queryByText('najstarsza')).toBeNull();
  });

  it('shows a dash for an empty stage', () => {
    render(<ProjectCard project={makeProject({ stage: '' })} />);
    expect(screen.getByText('—')).toBeDefined();
  });

  it('renders only safe links, opening in a new tab', () => {
    const links = { repo: 'https://github.com/KokkerStar/Menu', pr: 'http://x', deploy: null };
    render(<ProjectCard project={makeProject({ links })} />);
    const repo = screen.getByRole('link', { name: 'Repo' });
    expect(repo.getAttribute('href')).toBe('https://github.com/KokkerStar/Menu');
    expect(repo.getAttribute('target')).toBe('_blank');
    expect(repo.getAttribute('rel')).toBe('noopener noreferrer');
    expect(screen.queryByRole('link', { name: 'PR' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Wdrożenie' })).toBeNull();
  });
});
