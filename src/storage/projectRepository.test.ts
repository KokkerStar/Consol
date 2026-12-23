import { describe, expect, it } from 'vitest';
import { seedProjects } from '../domain/seedProjects';
import {
  createMemoryStorage,
  createProjectRepository,
  openStorage,
  STORAGE_KEY,
  type StorageLike,
} from './projectRepository';

const throwingStorage: StorageLike = {
  getItem: () => {
    throw new Error('blocked');
  },
  setItem: () => {
    throw new Error('quota');
  },
};

describe('createProjectRepository', () => {
  it('returns empty when nothing is stored', () => {
    expect(createProjectRepository(createMemoryStorage()).load()).toEqual({ kind: 'empty' });
  });

  it('saves a versioned envelope and loads it back', () => {
    const storage = createMemoryStorage();
    const repository = createProjectRepository(storage);
    expect(repository.save(seedProjects)).toBe(true);
    expect(JSON.parse(storage.getItem(STORAGE_KEY)!)).toEqual({
      version: 1,
      projects: seedProjects,
    });
    expect(repository.load()).toEqual({ kind: 'ok', projects: seedProjects });
  });

  it.each(['{zły', '{"version":2,"projects":[]}', '{"version":1}'])(
    'returns error for stored value %s',
    (raw) => {
      const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
      expect(createProjectRepository(storage).load()).toEqual({ kind: 'error' });
    },
  );

  it('returns error when getItem throws and false when setItem throws', () => {
    const repository = createProjectRepository(throwingStorage);
    expect(repository.load()).toEqual({ kind: 'error' });
    expect(repository.save(seedProjects)).toBe(false);
  });
});

describe('openStorage', () => {
  it('returns the storage it can open', () => {
    const storage = createMemoryStorage();
    expect(openStorage(() => storage)).toBe(storage);
  });

  it('turns a blocked storage into read and save errors', () => {
    const repository = createProjectRepository(
      openStorage(() => {
        throw new Error('SecurityError');
      }),
    );
    expect(repository.load()).toEqual({ kind: 'error' });
    expect(repository.save(seedProjects)).toBe(false);
  });
});
