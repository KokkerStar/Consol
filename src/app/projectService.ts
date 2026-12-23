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

export type ProjectService = {
  /** Ta sama referencja aż do następnej udanej zmiany (pod useSyncExternalStore). */
  getState(): ServiceState;
  subscribe(listener: () => void): () => void;
  updateProject(id: string, input: ProjectEditInput): UpdateResult;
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
      if (state.kind !== 'ready') {
        return { ok: false, reason: 'notFound' };
      }

      const index = state.projects.findIndex((project) => project.id === id);
      if (index === -1) {
        return { ok: false, reason: 'notFound' };
      }

      const existing = state.projects[index]!;
      const editResult = applyProjectEdit(existing, input, {
        now: deps.now(),
        today: deps.today(),
      });
      if (!editResult.ok) {
        return { ok: false, reason: 'invalid', errors: editResult.errors };
      }

      const nextProjects = state.projects.map((project, i) =>
        i === index ? editResult.project : project,
      );
      if (!deps.repository.save(nextProjects)) {
        return { ok: false, reason: 'saveFailed' };
      }

      state = { kind: 'ready', projects: nextProjects };
      for (const listener of listeners) {
        listener();
      }
      return { ok: true };
    },
  };
}
