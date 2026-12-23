import type { Project } from '../domain/project';

export type StorageLike = Pick<Storage, 'getItem' | 'setItem'>;
export const STORAGE_KEY = 'consol.projects.v1';

/** 'ok' niesie surową listę z koperty; walidację robi app przez parseProjects. */
export type LoadResult = { kind: 'empty' } | { kind: 'ok'; projects: unknown } | { kind: 'error' };

export type ProjectRepository = {
  load(): LoadResult;
  /** Zapisuje `{ version: 1, projects }` jako JSON; false, gdy setItem rzuci wyjątek. */
  save(projects: readonly Project[]): boolean;
};

export function createProjectRepository(storage: StorageLike): ProjectRepository {
  return {
    load(): LoadResult {
      let raw: string | null;
      try {
        raw = storage.getItem(STORAGE_KEY);
      } catch {
        return { kind: 'error' };
      }

      if (raw === null) {
        return { kind: 'empty' };
      }

      let parsed: unknown;
      try {
        parsed = JSON.parse(raw);
      } catch {
        return { kind: 'error' };
      }

      if (
        typeof parsed !== 'object' ||
        parsed === null ||
        Array.isArray(parsed) ||
        (parsed as Record<string, unknown>).version !== 1 ||
        !Array.isArray((parsed as Record<string, unknown>).projects)
      ) {
        return { kind: 'error' };
      }

      return { kind: 'ok', projects: (parsed as Record<string, unknown>).projects };
    },

    save(projects: readonly Project[]): boolean {
      try {
        storage.setItem(STORAGE_KEY, JSON.stringify({ version: 1, projects }));
        return true;
      } catch {
        return false;
      }
    },
  };
}

/** Pamięć na Map — do testów. */
export function createMemoryStorage(initial?: Record<string, string>): StorageLike {
  const map = new Map<string, string>(initial ? Object.entries(initial) : undefined);
  return {
    getItem(key: string): string | null {
      return map.get(key) ?? null;
    },
    setItem(key: string, value: string): void {
      map.set(key, value);
    },
  };
}

/** Zwraca storage z `get`; gdy `get` rzuci wyjątek, zwraca StorageLike, którego obie metody rzucają. */
export function openStorage(get: () => StorageLike): StorageLike {
  try {
    return get();
  } catch (error) {
    const fail = (): never => {
      throw error;
    };
    return {
      getItem: fail,
      setItem: fail,
    };
  }
}
