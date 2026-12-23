import { LIMITS, type Project } from './project';

export type NameError = 'empty' | 'tooLong';
export type CreateResult = { ok: true; project: Project } | { ok: false; error: NameError };

/** Slug [a-z0-9-] z nazwy; 'projekt', gdy nic nie zostaje. */
export function slugify(name: string): string {
  const slug = name
    .toLowerCase()
    .replace(/ł/g, 'l')
    .normalize('NFD')
    .replace(/\p{M}/gu, '')
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-|-$/g, '');
  return slug || 'projekt';
}

function uniqueId(base: string, existingIds: readonly string[]): string {
  const taken = new Set(existingIds);
  if (!taken.has(base)) return base;
  let suffix = 2;
  while (taken.has(`${base}-${suffix}`)) {
    suffix += 1;
  }
  return `${base}-${suffix}`;
}

/** Nowy pomysł z samej nazwy. */
export function createProject(
  name: string,
  ctx: { now: number; existingIds: readonly string[] },
): CreateResult {
  const trimmed = name.trim();
  if (trimmed.length === 0) {
    return { ok: false, error: 'empty' };
  }
  if (trimmed.length > LIMITS.name) {
    return { ok: false, error: 'tooLong' };
  }

  return {
    ok: true,
    project: {
      id: uniqueId(slugify(trimmed), ctx.existingIds),
      name: trimmed,
      status: 'idea',
      stage: '',
      nextStep: '',
      recentChanges: [],
      links: { repo: null, pr: null, deploy: null },
      notes: '',
      updatedAt: ctx.now,
    },
  };
}
