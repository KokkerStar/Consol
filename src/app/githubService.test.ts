import { describe, expect, it, vi } from 'vitest';
import type { GithubSnapshot, RepoRef } from '../domain/github';
import type { GithubFetchResult } from '../github/githubClient';
import { createGithubCache } from '../storage/githubCache';
import { createMemoryStorage, type StorageLike } from '../storage/projectRepository';
import { createGithubService } from './githubService';

const HALF_HOUR = 30 * 60_000;
const [a, b, c] = ['a', 'b', 'c'].map((name): RepoRef => ({ owner: 'x', name })) as [
  RepoRef,
  RepoRef,
  RepoRef,
];
const snap = (fetchedAt: number): GithubSnapshot => ({
  fetchedAt,
  commits: [],
  pulls: [],
  morePulls: false,
});

function setup(storage: StorageLike = createMemoryStorage()) {
  const clock = { now: 1_000_000 };
  const replies = new Map<string, GithubFetchResult>();
  const fetchSnapshot = vi.fn(async (ref: RepoRef): Promise<GithubFetchResult> => {
    await Promise.resolve();
    return replies.get(ref.name) ?? { ok: true, snapshot: snap(clock.now) };
  });
  const service = createGithubService({
    client: { fetchSnapshot },
    cache: createGithubCache(storage),
    now: () => clock.now,
  });
  const asked = () => fetchSnapshot.mock.calls.map(([ref]) => ref.name);
  const entry = (name: string) => service.getState().entries.get(`x/${name}`);
  return { service, storage, clock, replies, fetchSnapshot, asked, entry };
}

describe('createGithubService', () => {
  it('starts from the cache without asking GitHub', async () => {
    const { service, storage } = setup();
    await service.refreshAll([a]);
    const next = setup(storage);
    expect(next.entry('a')).toEqual({ snapshot: snap(1_000_000), error: null });
    expect(next.asked()).toEqual([]);
  });

  it('asks only for missing or stale repos unless all are requested', async () => {
    const { service, clock, asked } = setup();
    await service.refreshStale([a, b]);
    clock.now += HALF_HOUR - 1;
    const before = service.getState();
    expect(await service.refreshStale([a, b])).toEqual({ updated: 0, failed: 0, stopped: null });
    expect(service.getState()).toBe(before);
    expect(asked()).toEqual(['a', 'b']);
    await service.refreshAll([a, b]);
    clock.now += HALF_HOUR;
    expect(await service.refreshStale([a, b])).toEqual({ updated: 2, failed: 0, stopped: null });
    expect(asked()).toEqual(['a', 'b', 'a', 'b', 'a', 'b']);
  });

  it('runs one queue and picks up repos added while loading', async () => {
    const { service, asked } = setup();
    const loading: boolean[] = [];
    service.subscribe(() => loading.push(service.getState().loading));
    const results = await Promise.all([
      service.refreshStale([a]),
      service.refreshStale([a]),
      service.refreshStale([a, b]),
    ]);
    expect(asked()).toEqual(['a', 'b']);
    expect(results).toEqual(Array(3).fill({ updated: 2, failed: 0, stopped: null }));
    expect(loading[0]).toBe(true);
    expect(loading.at(-1)).toBe(false);
    expect(loading.filter((value) => !value)).toHaveLength(1);
  });

  it.each(['notFound', 'failed'] as const)(
    'keeps old data after %s and goes on',
    async (reason) => {
      const { service, clock, replies, asked, entry } = setup();
      await service.refreshAll([a]);
      replies.set('a', { ok: false, reason });
      clock.now += HALF_HOUR;
      expect(await service.refreshStale([a, b])).toEqual({ updated: 1, failed: 1, stopped: null });
      expect(entry('a')).toEqual({ snapshot: snap(1_000_000), error: reason });
      expect(entry('b')?.error).toBeNull();
      await service.refreshStale([a, b]);
      expect(asked()).toEqual(['a', 'a', 'b']);
      replies.clear();
      await service.refreshAll([a]);
      expect(entry('a')).toEqual({ snapshot: snap(clock.now), error: null });
    },
  );

  it('stops the queue when the network is down', async () => {
    const { service, replies, asked, entry } = setup();
    replies.set('b', { ok: false, reason: 'network' });
    expect(await service.refreshAll([a, b, c])).toEqual({
      updated: 1,
      failed: 1,
      stopped: 'network',
    });
    expect(asked()).toEqual(['a', 'b']);
    expect(entry('b')).toEqual({ snapshot: null, error: 'network' });
    expect(entry('c')).toBeUndefined();
    expect(service.getState().loading).toBe(false);
  });

  it('waits for the rate limit, also in a new window', async () => {
    const { service, storage, clock, replies, asked, entry } = setup();
    const until = clock.now + 5000;
    replies.set('a', { ok: false, reason: 'rateLimited', until });
    const stopped = { updated: 0, failed: 0, stopped: 'rateLimited' };
    expect(await service.refreshAll([a, b])).toEqual(stopped);
    expect(asked()).toEqual(['a']);
    expect(entry('a')).toBeUndefined();

    const next = setup(storage);
    expect(next.service.getState().blockedUntil).toBe(until);
    expect(await next.service.refreshStale([a])).toEqual(stopped);
    expect(await next.service.refreshAll([a])).toEqual(stopped);
    expect(next.asked()).toEqual([]);
    next.clock.now = until;
    await next.service.refreshAll([a]);
    expect(next.service.getState().blockedUntil).toBeNull();
    service.reload();
    expect(service.getState().blockedUntil).toBeNull();
  });

  it('shares results between windows', async () => {
    const first = setup();
    const second = setup(first.storage);
    await first.service.refreshAll([a]);
    await second.service.refreshAll([b]);
    first.service.reload();
    expect([...first.service.getState().entries.keys()]).toEqual(['x/a', 'x/b']);
    expect([...setup(first.storage).service.getState().entries.keys()]).toEqual(['x/a', 'x/b']);
    expect(first.asked()).toEqual(['a']);
  });

  it('works when the cache cannot be saved', async () => {
    const fail = () => {
      throw new Error('blocked');
    };
    const { service, entry } = setup({ getItem: fail, setItem: fail });
    expect(await service.refreshAll([a])).toEqual({ updated: 1, failed: 0, stopped: null });
    service.reload();
    expect(entry('a')?.snapshot).toEqual(snap(1_000_000));
  });
});
