import { describe, expect, it } from 'vitest';
import { safeHttpsUrl } from './project';
import { seedProjects } from './seedProjects';

describe('seedProjects', () => {
  it('contains the five tracked projects with their statuses', () => {
    expect(seedProjects.map((p) => [p.id, p.status])).toEqual([
      ['learnter', 'done'],
      ['ideas', 'done'],
      ['menu', 'almostDone'],
      ['capital', 'active'],
      ['consol', 'active'],
    ]);
  });

  it('has unique slug ids', () => {
    const ids = seedProjects.map((p) => p.id);
    expect(new Set(ids).size).toBe(ids.length);
    for (const id of ids) expect(id).toMatch(/^[a-z0-9-]+$/);
  });

  it('has only safe https links', () => {
    for (const { links } of seedProjects) {
      for (const url of [links.repo, links.pr, links.deploy]) {
        if (url !== null) expect(safeHttpsUrl(url)).toBe(url);
      }
    }
  });
});
