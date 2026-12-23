import {
  LIMITS,
  safeHttpsUrl,
  type Project,
  type ProjectLinks,
  type ProjectStatus,
} from './project';

/** Surowe wartości formularza edycji. Pusty tekst = brak. */
export type ProjectEditInput = {
  status: ProjectStatus;
  stage: string;
  nextStep: string;
  notes: string;
  links: { repo: string; pr: string; deploy: string };
  newChange: string;
};

export type EditField = 'stage' | 'nextStep' | 'notes' | 'repo' | 'pr' | 'deploy' | 'newChange';
export type EditError = 'tooLong' | 'notHttps';
export type EditErrors = Partial<Record<EditField, EditError>>;
export type EditResult = { ok: true; project: Project } | { ok: false; errors: EditErrors };

/** Wartości startowe formularza: linki null → '', newChange ''. */
export function toEditInput(project: Project): ProjectEditInput {
  return {
    status: project.status,
    stage: project.stage,
    nextStep: project.nextStep,
    notes: project.notes,
    links: {
      repo: project.links.repo ?? '',
      pr: project.links.pr ?? '',
      deploy: project.links.deploy ?? '',
    },
    newChange: '',
  };
}

function parseLink(raw: string): { ok: true; value: string | null } | { ok: false } {
  const trimmed = raw.trim();
  if (trimmed === '') return { ok: true, value: null };
  const safe = safeHttpsUrl(trimmed);
  if (safe === null) return { ok: false };
  return { ok: true, value: safe };
}

/** Waliduje i stosuje edycję; projekt wejściowy bez zmian. */
export function applyProjectEdit(
  project: Project,
  input: ProjectEditInput,
  ctx: { now: number; today: string },
): EditResult {
  const errors: EditErrors = {};

  const stage = input.stage.trim();
  if (stage.length > LIMITS.stage) {
    errors.stage = 'tooLong';
  }

  const nextStep = input.nextStep.trim();
  if (nextStep.length > LIMITS.nextStep) {
    errors.nextStep = 'tooLong';
  }

  const notes = input.notes.trim();
  if (notes.length > LIMITS.notes) {
    errors.notes = 'tooLong';
  }

  const newChange = input.newChange.trim();
  if (newChange.length > LIMITS.changeText) {
    errors.newChange = 'tooLong';
  }

  const repoResult = parseLink(input.links.repo);
  if (!repoResult.ok) errors.repo = 'notHttps';

  const prResult = parseLink(input.links.pr);
  if (!prResult.ok) errors.pr = 'notHttps';

  const deployResult = parseLink(input.links.deploy);
  if (!deployResult.ok) errors.deploy = 'notHttps';

  if (Object.keys(errors).length > 0 || !repoResult.ok || !prResult.ok || !deployResult.ok) {
    return { ok: false, errors };
  }

  const links: ProjectLinks = {
    repo: repoResult.value,
    pr: prResult.value,
    deploy: deployResult.value,
  };

  const recentChanges =
    newChange.length > 0
      ? [{ date: ctx.today, text: newChange }, ...project.recentChanges].slice(
          0,
          LIMITS.recentChanges,
        )
      : [...project.recentChanges];

  return {
    ok: true,
    project: {
      id: project.id,
      name: project.name,
      status: input.status,
      stage,
      nextStep,
      recentChanges,
      links,
      notes,
      updatedAt: ctx.now,
    },
  };
}

/** Data lokalna 'YYYY-MM-DD' (getFullYear / getMonth / getDate, z zerami wiodącymi). */
export function formatLocalDate(date: Date): string {
  const year = String(date.getFullYear()).padStart(4, '0');
  const month = String(date.getMonth() + 1).padStart(2, '0');
  const day = String(date.getDate()).padStart(2, '0');
  return `${year}-${month}-${day}`;
}
