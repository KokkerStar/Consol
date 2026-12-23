import {
  LIMITS,
  safeHttpsUrl,
  STATUS_ORDER,
  type Project,
  type ProjectChange,
  type ProjectLinks,
  type ProjectStatus,
} from './project';

const ID_PATTERN = /^[a-z0-9-]+$/;
const DATE_PATTERN = /^\d{4}-\d{2}-\d{2}$/;

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isProjectStatus(value: unknown): value is ProjectStatus {
  return typeof value === 'string' && (STATUS_ORDER as readonly string[]).includes(value);
}

function parseLink(value: unknown): { ok: true; value: string | null } | { ok: false } {
  if (value === null) return { ok: true, value: null };
  if (typeof value !== 'string') return { ok: false };
  const safe = safeHttpsUrl(value);
  if (safe === null) return { ok: false };
  return { ok: true, value: safe };
}

function parseLinks(value: unknown): ProjectLinks | null {
  if (!isRecord(value)) return null;
  const repo = parseLink(value.repo);
  const pr = parseLink(value.pr);
  const deploy = parseLink(value.deploy);
  if (!repo.ok || !pr.ok || !deploy.ok) return null;
  return {
    repo: repo.value,
    pr: pr.value,
    deploy: deploy.value,
  };
}

function parseRecentChanges(value: unknown): ProjectChange[] | null {
  if (!Array.isArray(value) || value.length > LIMITS.recentChanges) return null;
  const result: ProjectChange[] = [];
  for (const item of value) {
    if (!isRecord(item)) return null;
    if (typeof item.date !== 'string' || !DATE_PATTERN.test(item.date)) return null;
    if (typeof item.text !== 'string') return null;
    const text = item.text.trim();
    if (text.length < 1 || text.length > LIMITS.changeText) return null;
    result.push({ date: item.date, text });
  }
  return result;
}

function parseProject(value: unknown): Project | null {
  if (!isRecord(value)) return null;

  if (typeof value.id !== 'string' || !ID_PATTERN.test(value.id)) return null;

  if (typeof value.name !== 'string') return null;
  const name = value.name.trim();
  if (name.length < 1 || name.length > LIMITS.name) return null;

  if (!isProjectStatus(value.status)) return null;

  if (typeof value.stage !== 'string' || value.stage.length > LIMITS.stage) return null;
  if (typeof value.nextStep !== 'string' || value.nextStep.length > LIMITS.nextStep) return null;
  if (typeof value.notes !== 'string' || value.notes.length > LIMITS.notes) return null;

  const recentChanges = parseRecentChanges(value.recentChanges);
  if (recentChanges === null) return null;

  const links = parseLinks(value.links);
  if (links === null) return null;

  if (typeof value.updatedAt !== 'number' || !Number.isFinite(value.updatedAt)) return null;

  return {
    id: value.id,
    name,
    status: value.status,
    stage: value.stage,
    nextStep: value.nextStep,
    recentChanges,
    links,
    notes: value.notes,
    updatedAt: value.updatedAt,
  };
}

/** Pełna walidacja listy projektów (zapis, później import T05). Błąd w dowolnym elemencie → null. */
export function parseProjects(value: unknown): Project[] | null {
  if (!Array.isArray(value)) return null;
  const projects: Project[] = [];
  const seenIds = new Set<string>();
  for (const item of value) {
    const project = parseProject(item);
    if (project === null || seenIds.has(project.id)) return null;
    seenIds.add(project.id);
    projects.push(project);
  }
  return projects;
}
