import { describe, expect, it } from 'vitest';
import type { GithubSnapshot } from '../domain/github';
import { createGithubCache, GITHUB_CACHE_KEY } from './githubCache';
import { createMemoryStorage } from './projectRepository';

const snapshot: GithubSnapshot = { fetchedAt: 1, commits: [], pulls: [], morePulls: false };
const empty = { blockedUntil: null, snapshots: new Map() };
const load = (raw: string) =>
  createGithubCache(createMemoryStorage({ [GITHUB_CACHE_KEY]: raw })).load();

describe('createGithubCache', () => {
  it('round-trips the data', () => {
    const cache = createGithubCache(createMemoryStorage());
    const data = { blockedUntil: 5, snapshots: new Map([['a/b', snapshot]]) };
    expect(cache.load()).toEqual(empty);
    expect(cache.save(data)).toBe(true);
    expect(cache.load()).toEqual(data);
  });

  it.each(['{', 'null', '[]', '{"version":2,"snapshots":{}}', '{"version":1}'])(
    'treats %s as empty',
    (raw) => {
      expect(load(raw)).toEqual(empty);
    },
  );

  it('skips only the broken entry', () => {
    const raw = JSON.stringify({
      version: 1,
      blockedUntil: 'x',
      snapshots: { 'a/b': snapshot, 'c/d': { fetchedAt: 1 } },
    });
    expect(load(raw)).toEqual({ blockedUntil: null, snapshots: new Map([['a/b', snapshot]]) });
  });

  it('survives a storage that throws', () => {
    const fail = () => {
      throw new Error('blocked');
    };
    const cache = createGithubCache({ getItem: fail, setItem: fail });
    expect(cache.load()).toEqual(empty);
    expect(cache.save(empty)).toBe(false);
  });
});
