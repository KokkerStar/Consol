import { describe, expect, it } from 'vitest';
import { createProject, slugify } from './createProject';
import { parseProjects } from './parseProjects';

describe('slugify', () => {
  it.each([
    ['Kapitał i budżet', 'kapital-i-budzet'],
    ['  Żółć!! 2.0 ', 'zolc-2-0'],
    ['日本', 'projekt'],
  ])('turns %j into %j', (name, slug) => {
    expect(slugify(name)).toBe(slug);
  });
});

describe('createProject', () => {
  it('creates a valid idea from a trimmed name', () => {
    const result = createProject('  Nowy pomysł ', { now: 1000, existingIds: [] });
    if (!result.ok) throw new Error('expected ok');
    expect(result.project).toEqual({
      id: 'nowy-pomysl',
      name: 'Nowy pomysł',
      status: 'idea',
      stage: '',
      nextStep: '',
      recentChanges: [],
      links: { repo: null, pr: null, deploy: null },
      notes: '',
      updatedAt: 1000,
    });
    expect(parseProjects([result.project])).toEqual([result.project]);
  });

  it('uses the first free suffix when the id is taken', () => {
    const result = createProject('Menu', { now: 1000, existingIds: ['menu', 'menu-2'] });
    expect(result.ok && result.project.id).toBe('menu-3');
  });

  it('validates the name length after trimming', () => {
    const ctx = { now: 1000, existingIds: [] };
    expect(createProject('   ', ctx)).toEqual({ ok: false, error: 'empty' });
    expect(createProject(` ${'a'.repeat(60)} `, ctx).ok).toBe(true);
    expect(createProject('a'.repeat(61), ctx)).toEqual({ ok: false, error: 'tooLong' });
  });
});
