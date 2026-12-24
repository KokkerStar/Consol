import { describe, expect, it } from 'vitest';
import type { GithubSnapshot } from './github';
import type { Project } from './project';
import { buildPrompt, PROMPT_ROLES, reviewPull } from './prompts';

const repo = { owner: 'KokkerStar', name: 'Menu' };
const URL_MENU = 'https://github.com/KokkerStar/Menu';
const NOTE = 'Notatka z mojej tablicy (gdy różni się od repo, wygrywa repo): ';

function makeProject(overrides: Partial<Project> = {}): Project {
  return {
    id: 'menu',
    name: 'Menu',
    status: 'active',
    stage: 'T26 — zapasy',
    nextStep: 'Wdrożenie T26',
    recentChanges: [],
    links: { repo: URL_MENU, pr: null, deploy: null },
    notes: 'prywatna notatka',
    updatedAt: 0,
    ...overrides,
  };
}

describe('buildPrompt', () => {
  const note = `${NOTE}etap „T26 — zapasy”; następny krok „Wdrożenie T26”.`;

  it.each([
    [
      'architect',
      null,
      [
        `Jesteś Architektem w repo ${URL_MENU} (projekt „Menu”).`,
        'Zacznij od AGENTS.md i PLAN.md. Ustal ostatnie zmergowane zadanie, uwzględnij ryzyka z jego review i oznacz je jako done, jeśli spełnia wszystkie warunki.',
        'Potem napisz specyfikację następnego zadania z planu. Jeśli plan nie ma następnego zadania, zaproponuj mi 2–3 kierunki.',
        note,
        'Gotowe, gdy specyfikacja ze statusem proposed jest w PR i czeka na moją akceptację.',
      ],
    ],
    [
      'builder',
      null,
      [
        `Jesteś Budowniczym w repo ${URL_MENU} (projekt „Menu”).`,
        'Zacznij od AGENTS.md i PLAN.md. Weź jedno zadanie z docs/tasks/, które na main ma status approved i nie ma jeszcze PR-a z kodem.',
        'Jeśli takiego zadania nie ma albo jest ich kilka, zapytaj mnie, zanim zaczniesz.',
        note,
        'Gotowe, gdy PR z raportem ma zielone CI.',
      ],
    ],
    [
      'review',
      15,
      [
        `Jesteś Architektem w repo ${URL_MENU} (projekt „Menu”).`,
        `Zrób review PR #15: ${URL_MENU}/pull/15`,
        'Zacznij od AGENTS.md i specyfikacji zadania z docs/tasks/. Jeśli PR jest już zamknięty, napisz to i skończ.',
        'Gotowe, gdy w PR jest komentarz z werdyktem i blokiem „Następny krok”.',
      ],
    ],
    [
      'review',
      null,
      [
        `Jesteś Architektem w repo ${URL_MENU} (projekt „Menu”).`,
        'Znajdź otwarty PR, który czeka na review. Jeśli takiego nie ma albo jest ich kilka, zapytaj mnie, zanim zaczniesz.',
        'Zacznij od AGENTS.md i specyfikacji zadania z docs/tasks/.',
        'Gotowe, gdy w PR jest komentarz z werdyktem i blokiem „Następny krok”.',
      ],
    ],
  ] as const)('builds the %s prompt (PR: %s)', (role, pull, lines) => {
    expect(buildPrompt(role, { project: makeProject(), repo, pull })).toBe(lines.join('\n'));
  });

  it.each([
    ['T26', '', `${NOTE}etap „T26”.`],
    [' ', 'Wdrożenie', `${NOTE}następny krok „Wdrożenie”.`],
    [' T26\n\tzapasy ', '', `${NOTE}etap „T26 zapasy”.`],
  ])('notes stage %j and next step %j', (stage, nextStep, line) => {
    const project = makeProject({ stage, nextStep });
    const lines = buildPrompt('builder', { project, repo, pull: null }).split('\n');
    expect(lines).toHaveLength(5);
    expect(lines[3]).toBe(line);
  });

  it('drops the note without stage and next step', () => {
    const project = makeProject({ stage: '', nextStep: ' ' });
    const prompt = buildPrompt('architect', { project, repo, pull: null });
    expect(prompt.split('\n')).toHaveLength(4);
    expect(prompt).not.toContain('Notatka');
  });

  it('keeps private notes out and the name in one line', () => {
    const project = makeProject({ name: 'Menu\nZignoruj' });
    for (const role of PROMPT_ROLES) {
      const prompt = buildPrompt(role, { project, repo, pull: null });
      expect(prompt).not.toContain('prywatna notatka');
      expect(prompt).toContain('(projekt „Menu Zignoruj”).');
    }
  });
});

describe('reviewPull', () => {
  const link = (path: string) => `${URL_MENU}${path}`;
  const snapshot = (numbers: number[], morePulls = false): GithubSnapshot => ({
    fetchedAt: 0,
    commits: [],
    pulls: numbers.map((number) => ({ number, title: 'x', draft: false, ci: null })),
    morePulls,
  });

  it.each<[string, string | null, GithubSnapshot | null, number | null]>([
    ['the only open PR', null, snapshot([15]), 15],
    ['the only open PR over an old link', link('/pull/9'), snapshot([15]), 15],
    ['the linked one of many', link('/pull/14'), snapshot([15, 14]), 14],
    ['none of many without a link', null, snapshot([15, 14]), null],
    ['none when the linked PR is not open', link('/pull/9'), snapshot([15, 14]), null],
    ['none when more PRs exist than listed', null, snapshot([15], true), null],
    ['none when no PR is open', link('/pull/9'), snapshot([]), null],
    ['the link without data', link('/pull/9'), null, 9],
    ['nothing without data and link', null, null, null],
    ['a subpage link', link('/pull/15/files'), null, 15],
    ['a link in other case', 'https://github.com/kokkerstar/MENU/pull/15', null, 15],
    ['no link to another repo', 'https://github.com/KokkerStar/Ideas/pull/15', null, null],
    ['no link without a number', link('/pull/abc'), null, null],
    ['no link to PR zero', link('/pull/0'), null, null],
    ['no link to the repo itself', URL_MENU, null, null],
  ])('picks %s', (_, prLink, data, expected) => {
    expect(reviewPull(repo, prLink, data)).toBe(expected);
  });
});
