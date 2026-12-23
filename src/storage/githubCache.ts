import { parseSnapshot, type GithubSnapshot } from '../domain/github';
import type { StorageLike } from './projectRepository';

export const GITHUB_CACHE_KEY = 'consol.github.v1';

export type GithubCacheData = {
  /** Limit GitHuba: do kiedy nie pytamy (epoch ms). */
  blockedUntil: number | null;
  /** Klucz z `repoKey`. */
  snapshots: ReadonlyMap<string, GithubSnapshot>;
};

export type GithubCache = {
  /** Nigdy nie rzuca; nieczytelny zapis to pusty cache. */
  load(): GithubCacheData;
  /** false, gdy zapis się nie udał. */
  save(data: GithubCacheData): boolean;
};

type Envelope = { version?: unknown; blockedUntil?: unknown; snapshots?: unknown } | null;

export function createGithubCache(storage: StorageLike): GithubCache {
  return {
    load(): GithubCacheData {
      const snapshots = new Map<string, GithubSnapshot>();
      const empty: GithubCacheData = { blockedUntil: null, snapshots };

      let parsed: Envelope;
      try {
        parsed = JSON.parse(storage.getItem(GITHUB_CACHE_KEY) ?? 'null') as Envelope;
      } catch {
        return empty;
      }
      if (
        parsed?.version !== 1 ||
        typeof parsed.snapshots !== 'object' ||
        parsed.snapshots === null
      ) {
        return empty;
      }

      for (const [key, value] of Object.entries(parsed.snapshots)) {
        const snapshot = parseSnapshot(value);
        if (snapshot !== null) {
          snapshots.set(key, snapshot);
        }
      }
      const { blockedUntil } = parsed;
      return { blockedUntil: typeof blockedUntil === 'number' ? blockedUntil : null, snapshots };
    },

    save({ blockedUntil, snapshots }: GithubCacheData): boolean {
      try {
        storage.setItem(
          GITHUB_CACHE_KEY,
          JSON.stringify({ version: 1, blockedUntil, snapshots: Object.fromEntries(snapshots) }),
        );
        return true;
      } catch {
        return false;
      }
    },
  };
}
