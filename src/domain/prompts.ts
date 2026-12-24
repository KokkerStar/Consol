import { parseRepoRef, repoKey, type GithubSnapshot, type RepoRef } from './github';
import type { Project } from './project';

export type PromptRole = 'architect' | 'builder' | 'review';

/** Kolejność przycisków na karcie. */
export const PROMPT_ROLES: readonly PromptRole[] = ['architect', 'builder', 'review'];

const PULL_PATH_PATTERN = /^\/[^/]+\/[^/]+\/pull\/([1-9]\d*)(?:\/|$)/;

function linkedPull(repo: RepoRef, prLink: string | null): number | null {
  const linkRepo = parseRepoRef(prLink);
  if (prLink === null || linkRepo === null || repoKey(linkRepo) !== repoKey(repo)) return null;
  const number = Number(PULL_PATH_PATTERN.exec(new URL(prLink).pathname)?.[1]);
  return Number.isSafeInteger(number) ? number : null;
}

/** Numer PR-a do review albo null, gdy nie da się wskazać jednego. */
export function reviewPull(
  repo: RepoRef,
  prLink: string | null,
  snapshot: GithubSnapshot | null,
): number | null {
  const [first, ...others] = snapshot?.pulls ?? [];
  if (first !== undefined && others.length === 0 && snapshot?.morePulls === false) {
    return first.number;
  }
  const linked = linkedPull(repo, prLink);
  if (snapshot === null || snapshot.pulls.some((pull) => pull.number === linked)) {
    return linked;
  }
  return null;
}

/** Tekst z karty w jednej linii: nowa linia mogłaby udawać osobne polecenie. */
function oneLine(text: string): string {
  return text.replace(/\s+/g, ' ').trim();
}

function boardNote(project: Project): string[] {
  const stage = oneLine(project.stage);
  const nextStep = oneLine(project.nextStep);
  const parts = [
    ...(stage === '' ? [] : [`etap „${stage}”`]),
    ...(nextStep === '' ? [] : [`następny krok „${nextStep}”`]),
  ];
  return parts.length === 0
    ? []
    : [`Notatka z mojej tablicy (gdy różni się od repo, wygrywa repo): ${parts.join('; ')}.`];
}

export function buildPrompt(
  role: PromptRole,
  { project, repo, pull }: { project: Project; repo: RepoRef; pull: number | null },
): string {
  const repoUrl = `https://github.com/${repo.owner}/${repo.name}`;
  const place = `w repo ${repoUrl} (projekt „${oneLine(project.name)}”).`;

  const lines: Record<PromptRole, string[]> = {
    architect: [
      `Jesteś Architektem ${place}`,
      'Zacznij od AGENTS.md i PLAN.md. Ustal ostatnie zmergowane zadanie, uwzględnij ryzyka z jego review i oznacz je jako done, jeśli spełnia wszystkie warunki.',
      'Potem napisz specyfikację następnego zadania z planu. Jeśli plan nie ma następnego zadania, zaproponuj mi 2–3 kierunki.',
      ...boardNote(project),
      'Gotowe, gdy specyfikacja ze statusem proposed jest w PR i czeka na moją akceptację.',
    ],
    builder: [
      `Jesteś Budowniczym ${place}`,
      'Zacznij od AGENTS.md i PLAN.md. Weź jedno zadanie z docs/tasks/, które na main ma status approved i nie ma jeszcze PR-a z kodem.',
      'Jeśli takiego zadania nie ma albo jest ich kilka, zapytaj mnie, zanim zaczniesz.',
      ...boardNote(project),
      'Gotowe, gdy PR z raportem ma zielone CI.',
    ],
    review: [
      `Jesteś Architektem ${place}`,
      ...(pull === null
        ? [
            'Znajdź otwarty PR, który czeka na review. Jeśli takiego nie ma albo jest ich kilka, zapytaj mnie, zanim zaczniesz.',
            'Zacznij od AGENTS.md i specyfikacji zadania z docs/tasks/.',
          ]
        : [
            `Zrób review PR #${pull}: ${repoUrl}/pull/${pull}`,
            'Zacznij od AGENTS.md i specyfikacji zadania z docs/tasks/. Jeśli PR jest już zamknięty, napisz to i skończ.',
          ]),
      'Gotowe, gdy w PR jest komentarz z werdyktem i blokiem „Następny krok”.',
    ],
  };
  return lines[role].join('\n');
}
