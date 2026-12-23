import { backupFileName, serializeBackup } from '../domain/backup';
import { createProject, type NameError } from '../domain/createProject';
import { parseProjects } from '../domain/parseProjects';
import type { Project } from '../domain/project';
import { applyProjectEdit, type EditErrors, type ProjectEditInput } from '../domain/projectEdit';
import type { ProjectRepository } from '../storage/projectRepository';

export type ServiceState = { kind: 'ready'; projects: readonly Project[] } | { kind: 'error' };

export type UpdateResult =
  | { ok: true }
  | { ok: false; reason: 'invalid'; errors: EditErrors }
  | { ok: false; reason: 'saveFailed' }
  | { ok: false; reason: 'notFound' };

export type AddResult =
  | { ok: true; project: Project }
  | { ok: false; reason: 'invalid'; error: NameError }
  | { ok: false; reason: 'saveFailed' };

export type RemoveResult = { ok: true } | { ok: false; reason: 'saveFailed' };

export type ExportResult =
  | { ok: true; fileName: string; text: string }
  | { ok: false; reason: 'readFailed' };

export type ImportResult = { ok: true } | { ok: false; reason: 'saveFailed' };

export type ProjectService = {
  /** Ta sama referencja aż do następnej udanej zmiany (pod useSyncExternalStore). */
  getState(): ServiceState;
  subscribe(listener: () => void): () => void;
  updateProject(id: string, input: ProjectEditInput): UpdateResult;
  addProject(name: string): AddResult;
  removeProject(id: string): RemoveResult;
  exportBackup(): ExportResult;
  /** Zastępuje całą listę projektami ze sprawdzonej kopii. */
  importBackup(projects: readonly Project[]): ImportResult;
  /** Wczytuje zapis ponownie po zmianie w innym oknie. */
  refresh(): void;
};

function loadInitialState(repository: ProjectRepository, seed: readonly Project[]): ServiceState {
  const loaded = repository.load();
  if (loaded.kind === 'empty') {
    repository.save(seed);
    return { kind: 'ready', projects: [...seed] };
  }
  if (loaded.kind === 'error') {
    return { kind: 'error' };
  }
  const parsed = parseProjects(loaded.projects);
  if (parsed === null) {
    return { kind: 'error' };
  }
  return { kind: 'ready', projects: parsed };
}

export function createProjectService(deps: {
  repository: ProjectRepository;
  seed: readonly Project[];
  now: () => number;
  today: () => string;
}): ProjectService {
  let state: ServiceState = loadInitialState(deps.repository, deps.seed);
  const listeners = new Set<() => void>();

  function notify(): void {
    for (const listener of listeners) {
      listener();
    }
  }

  function loadBaseProjects(): readonly Project[] | null {
    const loaded = deps.repository.load();
    if (loaded.kind === 'empty') {
      return state.kind === 'ready' ? state.projects : null;
    }
    if (loaded.kind === 'error') {
      return null;
    }
    return parseProjects(loaded.projects);
  }

  return {
    getState(): ServiceState {
      return state;
    },

    subscribe(listener: () => void): () => void {
      listeners.add(listener);
      return () => {
        listeners.delete(listener);
      };
    },

    updateProject(id: string, input: ProjectEditInput): UpdateResult {
      const base = loadBaseProjects();
      if (base === null) {
        return { ok: false, reason: 'saveFailed' };
      }

      const index = base.findIndex((project) => project.id === id);
      if (index === -1) {
        return { ok: false, reason: 'notFound' };
      }

      const existing = base[index]!;
      const editResult = applyProjectEdit(existing, input, {
        now: deps.now(),
        today: deps.today(),
      });
      if (!editResult.ok) {
        return { ok: false, reason: 'invalid', errors: editResult.errors };
      }

      const nextProjects = base.map((project, i) => (i === index ? editResult.project : project));
      if (!deps.repository.save(nextProjects)) {
        return { ok: false, reason: 'saveFailed' };
      }

      state = { kind: 'ready', projects: nextProjects };
      notify();
      return { ok: true };
    },

    addProject(name: string): AddResult {
      const base = loadBaseProjects();
      if (base === null) {
        return { ok: false, reason: 'saveFailed' };
      }

      const created = createProject(name, {
        now: deps.now(),
        existingIds: base.map((project) => project.id),
      });
      if (!created.ok) {
        return { ok: false, reason: 'invalid', error: created.error };
      }

      const nextProjects = [...base, created.project];
      if (!deps.repository.save(nextProjects)) {
        return { ok: false, reason: 'saveFailed' };
      }

      state = { kind: 'ready', projects: nextProjects };
      notify();
      return { ok: true, project: created.project };
    },

    removeProject(id: string): RemoveResult {
      const base = loadBaseProjects();
      if (base === null) {
        return { ok: false, reason: 'saveFailed' };
      }

      const nextProjects = base.filter((project) => project.id !== id);
      if (nextProjects.length === base.length) {
        state = { kind: 'ready', projects: base };
        notify();
        return { ok: true };
      }

      if (!deps.repository.save(nextProjects)) {
        return { ok: false, reason: 'saveFailed' };
      }

      state = { kind: 'ready', projects: nextProjects };
      notify();
      return { ok: true };
    },

    exportBackup(): ExportResult {
      const base = loadBaseProjects();
      if (base === null) {
        return { ok: false, reason: 'readFailed' };
      }
      return {
        ok: true,
        fileName: backupFileName(deps.today()),
        text: serializeBackup(base, deps.now()),
      };
    },

    importBackup(projects: readonly Project[]): ImportResult {
      // Bez świeżego odczytu: import zastępuje całość i ma działać też przy uszkodzonym zapisie.
      if (!deps.repository.save(projects)) {
        return { ok: false, reason: 'saveFailed' };
      }
      state = { kind: 'ready', projects: [...projects] };
      notify();
      return { ok: true };
    },

    refresh(): void {
      const loaded = deps.repository.load();
      if (loaded.kind === 'empty') {
        return;
      }
      if (loaded.kind === 'error') {
        state = { kind: 'error' };
        notify();
        return;
      }
      const parsed = parseProjects(loaded.projects);
      state = parsed === null ? { kind: 'error' } : { kind: 'ready', projects: parsed };
      notify();
    },
  };
}
