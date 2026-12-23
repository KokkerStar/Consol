import { describe, expect, it } from 'vitest';
import { sortProjects, type Project } from './project';
import { seedProjects } from './seedProjects';
import { boardProjects, countByFilter } from './statusFilter';

const menu = seedProjects.find((p) => p.id === 'menu')!;
const ids = (projects: readonly Project[]) => projects.map((p) => p.id);

describe('countByFilter', () => {
  it('counts projects per filter', () => {
    expect(countByFilter(seedProjects)).toEqual({
      all: 5,
      active: 2,
      almostDone: 1,
      idea: 0,
      done: 2,
    });
    expect(countByFilter([])).toEqual({ all: 0, active: 0, almostDone: 0, idea: 0, done: 0 });
  });
});

describe('boardProjects', () => {
  it('shows matching projects in board order', () => {
    expect(boardProjects(seedProjects, 'all', [])).toEqual(sortProjects(seedProjects));
    expect(ids(boardProjects(seedProjects, 'active', []))).toEqual(['consol', 'capital']);
    expect(boardProjects(seedProjects, 'idea', [])).toEqual([]);
  });

  it('keeps a draft outside the filter, once and in its current version', () => {
    const stale = { ...menu, stage: 'stary etap' };
    const active = boardProjects(seedProjects, 'active', [stale]);
    expect(ids(active)).toEqual(['consol', 'capital', 'menu']);
    expect(active[2]).toEqual(menu);
    expect(ids(boardProjects(seedProjects, 'almostDone', [stale]))).toEqual(['menu']);
  });

  it('keeps a draft of a removed project', () => {
    const others = seedProjects.filter((p) => p.id !== 'menu');
    expect(boardProjects(others, 'active', [menu])).toContainEqual(menu);
    expect(boardProjects([], 'all', [menu])).toEqual([menu]);
  });
});
