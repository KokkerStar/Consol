import {
  GITHUB_STALE_MS,
  isStale,
  repoKey,
  type GithubSnapshot,
  type RepoRef,
} from '../domain/github';
import type { GithubClient } from '../github/githubClient';
import type { GithubCache } from '../storage/githubCache';

export type RepoError = 'notFound' | 'network' | 'failed';
export type GithubEntry = { snapshot: GithubSnapshot | null; error: RepoError | null };

export type GithubState = {
  /** Klucz z `repoKey`. */
  entries: ReadonlyMap<string, GithubEntry>;
  loading: boolean;
  blockedUntil: number | null;
};

export type RefreshSummary = {
  updated: number;
  failed: number;
  stopped: 'network' | 'rateLimited' | null;
};

export type GithubService = {
  /** Ta sama referencja aż do zmiany (pod useSyncExternalStore). */
  getState(): GithubState;
  subscribe(listener: () => void): () => void;
  /** Pobiera repo bez danych i z danymi starszymi niż 30 min. */
  refreshStale(repos: readonly RepoRef[]): Promise<RefreshSummary>;
  /** Pobiera wszystkie podane repo. */
  refreshAll(repos: readonly RepoRef[]): Promise<RefreshSummary>;
  /** Wczytuje cache po zmianie w innym oknie; nie pyta sieci. */
  reload(): void;
};

type Queue = { repos: Map<string, RepoRef>; done: Promise<RefreshSummary> };

export function createGithubService(deps: {
  client: GithubClient;
  cache: GithubCache;
  now: () => number;
}): GithubService {
  const listeners = new Set<() => void>();
  /** Ostatnia nieudana próba w tym oknie, klucz z `repoKey`. */
  const failedAt = new Map<string, number>();
  let queue: Queue | null = null;
  let state: GithubState = { entries: new Map(), loading: false, blockedUntil: null };
  state = mergeCache();

  /** Stan uzupełniony o nowsze dane z cache; bez zmian zwraca tę samą referencję. */
  function mergeCache(): GithubState {
    const cached = deps.cache.load();
    const entries = new Map(state.entries);
    let changed = cached.blockedUntil !== state.blockedUntil;
    for (const [key, snapshot] of cached.snapshots) {
      const known = entries.get(key)?.snapshot ?? null;
      if (known === null || snapshot.fetchedAt > known.fetchedAt) {
        entries.set(key, { snapshot, error: null });
        failedAt.delete(key);
        changed = true;
      }
    }
    return changed ? { ...state, entries, blockedUntil: cached.blockedUntil } : state;
  }

  function setState(next: GithubState): void {
    if (next === state) return;
    state = next;
    for (const listener of listeners) {
      listener();
    }
  }

  function setEntry(key: string, entry: GithubEntry, blockedUntil = state.blockedUntil): void {
    setState({ ...state, entries: new Map(state.entries).set(key, entry), blockedUntil });
  }

  function isActive(until: number | null): boolean {
    return until !== null && deps.now() < until;
  }

  function saveSuccess(key: string, snapshot: GithubSnapshot): void {
    failedAt.delete(key);
    // Świeży odczyt: inne okno mogło w międzyczasie zapisać swoje repo albo nowy limit.
    const cached = deps.cache.load();
    const blockedUntil = isActive(cached.blockedUntil) ? cached.blockedUntil : null;
    deps.cache.save({ blockedUntil, snapshots: new Map(cached.snapshots).set(key, snapshot) });
    setEntry(key, { snapshot, error: null }, blockedUntil);
  }

  function saveBlock(until: number): void {
    deps.cache.save({ ...deps.cache.load(), blockedUntil: until });
    setState({ ...state, blockedUntil: until });
  }

  async function drain(repos: ReadonlyMap<string, RepoRef>): Promise<RefreshSummary> {
    const summary: RefreshSummary = { updated: 0, failed: 0, stopped: null };
    // Pętla po Map obejmuje też repo dołożone w trakcie.
    for (const [key, ref] of repos) {
      // Limit mogło w trakcie zgłosić inne okno.
      if (isActive(state.blockedUntil)) {
        summary.stopped = 'rateLimited';
        break;
      }
      const result = await deps.client.fetchSnapshot(ref);
      if (result.ok) {
        summary.updated += 1;
        saveSuccess(key, result.snapshot);
        continue;
      }
      if (result.reason === 'rateLimited') {
        summary.stopped = 'rateLimited';
        saveBlock(result.until);
        break;
      }
      summary.failed += 1;
      failedAt.set(key, deps.now());
      setEntry(key, { snapshot: state.entries.get(key)?.snapshot ?? null, error: result.reason });
      if (result.reason === 'network') {
        summary.stopped = 'network';
        break;
      }
    }
    queue = null;
    setState({ ...state, loading: false });
    return summary;
  }

  async function refresh(repos: readonly RepoRef[]): Promise<RefreshSummary> {
    if (isActive(state.blockedUntil)) {
      return { updated: 0, failed: 0, stopped: 'rateLimited' };
    }
    if (queue !== null) {
      for (const ref of repos) {
        queue.repos.set(repoKey(ref), ref);
      }
      return queue.done;
    }
    if (repos.length === 0) {
      return { updated: 0, failed: 0, stopped: null };
    }
    const pending = new Map(repos.map((ref) => [repoKey(ref), ref]));
    const done = drain(pending);
    // Kolejka przed powiadomieniem: odświeżenie wywołane przez słuchacza ma do niej dołączyć.
    queue = { repos: pending, done };
    setState({ ...state, loading: true });
    return done;
  }

  function needsRefresh(ref: RepoRef): boolean {
    const key = repoKey(ref);
    const lastFailure = failedAt.get(key);
    if (lastFailure !== undefined && deps.now() - lastFailure < GITHUB_STALE_MS) return false;
    return isStale(state.entries.get(key)?.snapshot ?? null, deps.now());
  }

  return {
    getState: () => state,

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    refreshStale: (repos) => refresh(repos.filter(needsRefresh)),
    refreshAll: (repos) => refresh(repos),
    reload: () => setState(mergeCache()),
  };
}
