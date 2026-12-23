import { describe, expect, it } from 'vitest';
import type { Project } from './project';
import {
  applyProjectEdit,
  formatLocalDate,
  toEditInput,
  type ProjectEditInput,
} from './projectEdit';

const ctx = { now: 1000, today: '2026-12-20' };

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'menu',
    name: 'Menu',
    status: 'almostDone',
    stage: 'T26',
    nextStep: 'Wdrożenie T26',
    recentChanges: [{ date: '2026-12-19', text: 'T25 gotowe' }],
    links: { repo: 'https://github.com/KokkerStar/Menu', pr: null, deploy: null },
    notes: '',
    updatedAt: 0,
    ...overrides,
  };
}

function makeInput(overrides: Partial<ProjectEditInput> = {}): ProjectEditInput {
  return { ...toEditInput(makeProject()), ...overrides };
}

describe('applyProjectEdit', () => {
  it('trims texts, maps empty links to null, prepends the new change', () => {
    const project = makeProject();
    const before = structuredClone(project);
    const result = applyProjectEdit(
      project,
      makeInput({
        status: 'active',
        stage: '  T27 — ilości  ',
        notes: ' notatka ',
        links: { repo: '', pr: ' https://github.com/KokkerStar/Menu/pull/9 ', deploy: '' },
        newChange: '  T02 gotowe ',
      }),
      ctx,
    );
    expect(result).toEqual({
      ok: true,
      project: {
        ...before,
        status: 'active',
        stage: 'T27 — ilości',
        notes: 'notatka',
        links: { repo: null, pr: 'https://github.com/KokkerStar/Menu/pull/9', deploy: null },
        recentChanges: [
          { date: '2026-12-20', text: 'T02 gotowe' },
          { date: '2026-12-19', text: 'T25 gotowe' },
        ],
        updatedAt: 1000,
      },
    });
    expect(project).toEqual(before);
  });

  it('keeps recent changes when the new change is blank', () => {
    const project = makeProject();
    const result = applyProjectEdit(project, makeInput({ newChange: '   ' }), ctx);
    expect(result.ok && result.project.recentChanges).toEqual(project.recentChanges);
  });

  it('keeps at most 10 changes, dropping the oldest', () => {
    const recentChanges = Array.from({ length: 10 }, (_, i) => ({
      date: '2026-12-01',
      text: `wpis ${i}`,
    }));
    const result = applyProjectEdit(
      makeProject({ recentChanges }),
      makeInput({ newChange: 'nowy' }),
      ctx,
    );
    if (!result.ok) throw new Error('expected ok');
    expect(result.project.recentChanges).toHaveLength(10);
    expect(result.project.recentChanges[0]).toEqual({ date: '2026-12-20', text: 'nowy' });
    expect(result.project.recentChanges.map((c) => c.text)).not.toContain('wpis 9');
  });

  it('enforces length limits after trimming', () => {
    expect(applyProjectEdit(makeProject(), makeInput({ stage: 'a'.repeat(120) }), ctx).ok).toBe(
      true,
    );
    expect(applyProjectEdit(makeProject(), makeInput({ stage: 'a'.repeat(121) }), ctx)).toEqual({
      ok: false,
      errors: { stage: 'tooLong' },
    });
    expect(applyProjectEdit(makeProject(), makeInput({ notes: 'a'.repeat(2001) }), ctx)).toEqual({
      ok: false,
      errors: { notes: 'tooLong' },
    });
  });

  it('rejects every non-https link in one result', () => {
    const result = applyProjectEdit(
      makeProject(),
      makeInput({ links: { repo: 'http://x.pl', pr: 'javascript:alert(1)', deploy: 'nie-url' } }),
      ctx,
    );
    expect(result).toEqual({
      ok: false,
      errors: { repo: 'notHttps', pr: 'notHttps', deploy: 'notHttps' },
    });
  });
});

describe('toEditInput', () => {
  it('maps null links to empty strings and round-trips', () => {
    const project = makeProject();
    const input = toEditInput(project);
    expect(input.links).toEqual({ repo: 'https://github.com/KokkerStar/Menu', pr: '', deploy: '' });
    expect(input.newChange).toBe('');
    expect(applyProjectEdit(project, input, ctx)).toEqual({
      ok: true,
      project: { ...project, updatedAt: 1000 },
    });
  });
});

describe('formatLocalDate', () => {
  it('formats the local date with leading zeros', () => {
    expect(formatLocalDate(new Date(2026, 0, 5, 23, 59))).toBe('2026-01-05');
  });
});
