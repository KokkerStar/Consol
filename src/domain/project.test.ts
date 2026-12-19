import { describe, expect, it } from 'vitest';
import {
  latestChanges,
  safeHttpsUrl,
  sortProjects,
  STATUS_LABELS,
  type Project,
  type ProjectStatus,
} from './project';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'p',
    name: 'Projekt',
    status: 'active',
    stage: '',
    nextStep: '',
    recentChanges: [],
    links: { repo: null, pr: null, deploy: null },
    notes: '',
    updatedAt: 0,
    ...overrides,
  };
}

describe('STATUS_LABELS', () => {
  it('has a Polish label for every status', () => {
    expect(STATUS_LABELS).toEqual({
      active: 'aktywny',
      almostDone: 'prawie gotowy',
      done: 'zakończony',
      idea: 'pomysł',
    });
  });
});

describe('sortProjects', () => {
  it('orders by status, then by Polish name, without mutating input', () => {
    const rows: [ProjectStatus, string][] = [
      ['done', 'Beta'],
      ['idea', 'Alfa'],
      ['active', 'Zeta'],
      ['almostDone', 'Omega'],
      ['active', 'ćma'],
      ['active', 'Cebula'],
    ];
    const input = rows.map(([status, name], i) => makeProject({ id: `p${i}`, status, name }));
    const before = input.map((p) => p.name);

    expect(sortProjects(input).map((p) => p.name)).toEqual([
      'Cebula',
      'ćma',
      'Zeta',
      'Omega',
      'Alfa',
      'Beta',
    ]);
    expect(input.map((p) => p.name)).toEqual(before);
  });
});

describe('latestChanges', () => {
  it('returns up to 3 newest changes, keeping input order on equal dates', () => {
    const project = makeProject({
      recentChanges: [
        { date: '2026-12-01', text: 'a' },
        { date: '2026-12-03', text: 'b' },
        { date: '2026-12-02', text: 'c' },
        { date: '2026-12-03', text: 'd' },
      ],
    });
    expect(latestChanges(project).map((c) => c.text)).toEqual(['b', 'd', 'c']);
  });

  it('returns an empty list when there are no changes', () => {
    expect(latestChanges(makeProject())).toEqual([]);
  });
});

describe('safeHttpsUrl', () => {
  it('keeps a valid https URL', () => {
    expect(safeHttpsUrl('https://github.com/KokkerStar/Menu')).toBe(
      'https://github.com/KokkerStar/Menu',
    );
  });

  it.each(['http://example.com', 'javascript:alert(1)', 'nie-url', '', null])(
    'rejects %s',
    (value) => {
      expect(safeHttpsUrl(value)).toBeNull();
    },
  );
});
