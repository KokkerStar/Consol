import { describe, expect, it } from 'vitest';
import { parseProjects } from './parseProjects';
import { seedProjects } from './seedProjects';

function seedCopy(): Record<string, unknown>[] {
  return JSON.parse(JSON.stringify(seedProjects)) as Record<string, unknown>[];
}

describe('parseProjects', () => {
  it('accepts a JSON copy of the seed data', () => {
    expect(parseProjects(seedCopy())).toEqual(seedProjects);
  });

  it('accepts an empty list', () => {
    expect(parseProjects([])).toEqual([]);
  });

  it.each([null, {}, 'x'])('rejects non-list value %j', (value) => {
    expect(parseProjects(value)).toBeNull();
  });

  const broken: Array<[string, (p: Record<string, unknown>) => void]> = [
    ['missing notes', (p) => delete p.notes],
    ['unknown status', (p) => (p.status = 'paused')],
    ['invalid id', (p) => (p.id = 'Menu X')],
    ['blank name', (p) => (p.name = '  ')],
    ['stage too long', (p) => (p.stage = 'a'.repeat(121))],
    [
      '11 changes',
      (p) =>
        (p.recentChanges = Array.from({ length: 11 }, () => ({ date: '2026-12-01', text: 'x' }))),
    ],
    ['bad change date', (p) => (p.recentChanges = [{ date: '19.12.2026', text: 'x' }])],
    ['http link', (p) => (p.links = { repo: 'http://x.pl', pr: null, deploy: null })],
    ['string updatedAt', (p) => (p.updatedAt = '1')],
  ];

  it.each(broken)('rejects the list when one project has %s', (_, breakIt) => {
    const projects = seedCopy();
    breakIt(projects[2]!);
    expect(parseProjects(projects)).toBeNull();
  });

  it('rejects duplicate ids', () => {
    const projects = seedCopy();
    projects[1]!.id = projects[0]!.id;
    expect(parseProjects(projects)).toBeNull();
  });

  it('drops unknown keys', () => {
    const projects = seedCopy();
    projects[0]!.extra = 1;
    expect(parseProjects(projects)?.[0]).not.toHaveProperty('extra');
  });
});
