import { describe, expect, it } from 'vitest';
import {
  ciStateFor,
  commitTitle,
  isStale,
  parseRepoRef,
  parseSnapshot,
  projectRepos,
  repoKey,
  type GithubSnapshot,
  type WorkflowRun,
} from './github';
import type { Project } from './project';
import { seedProjects } from './seedProjects';

const MIN = 60_000;
const SHA = 'a'.repeat(40);
const snapshot: GithubSnapshot = {
  fetchedAt: 1000,
  commits: [{ sha: SHA, title: 'feat: a', date: 500, ci: 'passed' }],
  pulls: [{ number: 12, title: 'docs: b', draft: true, ci: null }],
  morePulls: false,
};

describe('parseRepoRef', () => {
  it.each([
    'https://github.com/KokkerStar/Consol',
    'https://github.com/KokkerStar/Consol/',
    'https://github.com/KokkerStar/Consol.git',
    'https://github.com/KokkerStar/Consol/pull/11',
    'https://www.github.com/KokkerStar/Consol?tab=readme#top',
  ])('reads %s', (url) => {
    expect(parseRepoRef(url)).toEqual({ owner: 'KokkerStar', name: 'Consol' });
  });

  it.each([
    null,
    'nie adres',
    'http://github.com/a/b',
    'https://gitlab.com/a/b',
    'https://github.com.evil.pl/a/b',
    'https://github.com/a',
    'https://github.com/a/%2e%2e',
    'https://github.com/a/b%20c',
    'https://github.com/a/.git',
  ])('rejects %s', (url) => {
    expect(parseRepoRef(url)).toBeNull();
  });
});

describe('projectRepos', () => {
  it('lists every repo once, in board order', () => {
    const consol = seedProjects.find((p) => p.id === 'consol')!;
    const copy: Project = {
      ...consol,
      id: 'copy',
      name: 'Zzz',
      links: { ...consol.links, repo: 'https://github.com/kokkerstar/CONSOL' },
    };
    const noRepo: Project = { ...consol, id: 'no', links: { ...consol.links, repo: null } };
    expect(projectRepos([...seedProjects, copy, noRepo]).map(repoKey)).toEqual([
      'kokkerstar/consol',
      'kokkerstar/capital',
      'kokkerstar/menu',
      'kokkerstar/ideas',
      'kokkerstar/learnter',
    ]);
  });
});

describe('commitTitle', () => {
  it.each([
    ['Merge pull request #11 from a/b\n\nfeat: JSON backup', 'feat: JSON backup (#11)'],
    ['Merge pull request #11 from a/b', 'Merge pull request #11 from a/b'],
    ['  fix: focus \r\n\r\nbody', 'fix: focus'],
    ['', '(bez opisu)'],
    ['x'.repeat(300), 'x'.repeat(200)],
  ])('shortens %j', (message, title) => {
    expect(commitTitle(message)).toBe(title);
  });
});

describe('ciStateFor', () => {
  const run = (overrides: Partial<WorkflowRun> = {}): WorkflowRun => ({
    workflowId: 1,
    event: 'push',
    runNumber: 1,
    headSha: SHA,
    status: 'completed',
    conclusion: 'success',
    ...overrides,
  });

  it.each(['failure', 'timed_out', 'startup_failure', 'cancelled', 'action_required'])(
    'treats %s as failed, also next to a running workflow',
    (conclusion) => {
      const running = run({ workflowId: 2, status: 'in_progress', conclusion: null });
      expect(ciStateFor(SHA, [running, run({ conclusion })])).toBe('failed');
    },
  );

  it.each<[string, WorkflowRun[], string | null]>([
    ['no runs', [], null],
    ['another commit', [run({ headSha: 'b'.repeat(40) })], null],
    ['only skipped', [run({ conclusion: 'skipped' })], null],
    ['skipped and success', [run({ conclusion: 'skipped' }), run({ workflowId: 2 })], 'passed'],
    ['queued', [run(), run({ workflowId: 2, status: 'queued', conclusion: null })], 'running'],
    ['newer success', [run({ runNumber: 2 }), run({ conclusion: 'failure' })], 'passed'],
    [
      'another event',
      [run({ runNumber: 2 }), run({ event: 'x', conclusion: 'failure' })],
      'failed',
    ],
  ])('handles %s', (_, runs, expected) => {
    expect(ciStateFor(SHA, runs)).toBe(expected);
  });
});

describe('isStale', () => {
  it.each([
    [1000 + 30 * MIN - 1, false],
    [1000 + 30 * MIN, true],
    [999, true],
  ])('at %i is %s', (now, expected) => {
    expect(isStale(snapshot, now)).toBe(expected);
  });

  it('treats missing data as stale', () => {
    expect(isStale(null, 0)).toBe(true);
  });
});

describe('parseSnapshot', () => {
  it('accepts valid data and drops unknown keys', () => {
    expect(parseSnapshot({ ...snapshot, extra: 1 })).toEqual(snapshot);
  });

  const commit = snapshot.commits[0]!;
  const pull = snapshot.pulls[0]!;
  it.each<[string, unknown]>([
    ['null', null],
    ['a text fetchedAt', { ...snapshot, fetchedAt: '1' }],
    ['a bad sha', { ...snapshot, commits: [{ ...commit, sha: '../x' }] }],
    ['a bad date', { ...snapshot, commits: [{ ...commit, date: null }] }],
    ['a bad number', { ...snapshot, pulls: [{ ...pull, number: 1.5 }] }],
    ['a bad ci', { ...snapshot, pulls: [{ ...pull, ci: 'x' }] }],
    ['too many commits', { ...snapshot, commits: [commit, commit, commit, commit] }],
    ['missing morePulls', { ...snapshot, morePulls: undefined }],
  ])('rejects %s', (_, value) => {
    expect(parseSnapshot(value)).toBeNull();
  });
});
