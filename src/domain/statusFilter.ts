import { sortProjects, STATUS_ORDER, type Project, type ProjectStatus } from './project';

export type StatusFilter = 'all' | ProjectStatus;

/** 'all', potem statusy w kolejności STATUS_ORDER. */
export const FILTER_ORDER: readonly StatusFilter[] = ['all', ...STATUS_ORDER];

/** Wszystkie | Aktywne | Prawie gotowe | Pomysły | Zakończone */
export const FILTER_LABELS: Record<StatusFilter, string> = {
  all: 'Wszystkie',
  active: 'Aktywne',
  almostDone: 'Prawie gotowe',
  idea: 'Pomysły',
  done: 'Zakończone',
};

export function matchesFilter(status: ProjectStatus, filter: StatusFilter): boolean {
  return filter === 'all' || status === filter;
}

/** Liczba projektów na każdy filtr; 'all' = wszystkie. */
export function countByFilter(projects: readonly Project[]): Record<StatusFilter, number> {
  const counts: Record<StatusFilter, number> = {
    all: projects.length,
    active: 0,
    almostDone: 0,
    idea: 0,
    done: 0,
  };
  for (const project of projects) {
    counts[project.status] += 1;
  }
  return counts;
}

/** Karty do pokazania, w kolejności z sortProjects. */
export function boardProjects(
  projects: readonly Project[],
  filter: StatusFilter,
  drafts: readonly Project[],
): Project[] {
  const byId = new Map<string, Project>();
  const included = new Map<string, Project>();

  for (const project of projects) {
    byId.set(project.id, project);
    if (matchesFilter(project.status, filter)) {
      included.set(project.id, project);
    }
  }

  for (const draft of drafts) {
    if (!included.has(draft.id)) {
      included.set(draft.id, byId.get(draft.id) ?? draft);
    }
  }

  return sortProjects(Array.from(included.values()));
}
