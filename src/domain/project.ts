export type ProjectStatus = 'active' | 'almostDone' | 'done' | 'idea';

export type ProjectLinks = {
  repo: string | null;
  pr: string | null;
  deploy: string | null;
};

export type ProjectChange = {
  date: string;
  text: string;
};

export type Project = {
  id: string;
  name: string;
  status: ProjectStatus;
  stage: string;
  nextStep: string;
  recentChanges: ProjectChange[];
  links: ProjectLinks;
  notes: string;
  updatedAt: number;
};

export const LIMITS = {
  name: 60,
  stage: 120,
  nextStep: 200,
  notes: 2000,
  changeText: 200,
  recentChanges: 10,
} as const;

export const STATUS_ORDER: readonly ProjectStatus[] = ['active', 'almostDone', 'idea', 'done'];

export const STATUS_LABELS: Record<ProjectStatus, string> = {
  active: 'aktywny',
  almostDone: 'prawie gotowy',
  done: 'zakończony',
  idea: 'pomysł',
};

export function sortProjects(projects: readonly Project[]): Project[] {
  return [...projects].sort((a, b) => {
    const statusDiff = STATUS_ORDER.indexOf(a.status) - STATUS_ORDER.indexOf(b.status);
    if (statusDiff !== 0) return statusDiff;
    return a.name.localeCompare(b.name, 'pl', { sensitivity: 'base' });
  });
}

export function latestChanges(project: Project, limit = 3): ProjectChange[] {
  if (limit <= 0) return [];
  return [...project.recentChanges]
    .sort((a, b) => {
      if (a.date === b.date) return 0;
      return a.date > b.date ? -1 : 1;
    })
    .slice(0, limit);
}

export function safeHttpsUrl(value: string | null): string | null {
  if (!value) return null;
  try {
    const parsed = new URL(value);
    return parsed.protocol === 'https:' ? value : null;
  } catch {
    return null;
  }
}
