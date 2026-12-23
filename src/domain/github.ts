import { sortProjects, type Project } from './project';

export type RepoRef = { owner: string; name: string };
export type CiState = 'passed' | 'failed' | 'running';

export type GithubCommit = { sha: string; title: string; date: number; ci: CiState | null };
export type GithubPull = { number: number; title: string; draft: boolean; ci: CiState | null };

export type GithubSnapshot = {
  /** epoch ms */
  fetchedAt: number;
  /** Najnowsze pierwsze, maks. 3, gałąź domyślna. */
  commits: GithubCommit[];
  /** Otwarte, najnowsze pierwsze, maks. 3. */
  pulls: GithubPull[];
  /** Jest więcej otwartych PR-ów niż w `pulls`. */
  morePulls: boolean;
};

export type WorkflowRun = {
  workflowId: number;
  event: string;
  runNumber: number;
  headSha: string;
  status: string;
  conclusion: string | null;
};

export const GITHUB_LIST_LIMIT = 3;
export const GITHUB_STALE_MS = 30 * 60_000;

const TITLE_LIMIT = 200;
const OWNER_PATTERN = /^[A-Za-z0-9-]{1,39}$/;
const NAME_PATTERN = /^[A-Za-z0-9._-]{1,100}$/;
const SHA_PATTERN = /^[0-9a-f]{40}$/;
const MERGE_PATTERN = /^Merge pull request #(\d+) from /;
const FAILED_CONCLUSIONS: ReadonlySet<string | null> = new Set([
  'failure',
  'timed_out',
  'startup_failure',
  'cancelled',
  'action_required',
]);

export function parseRepoRef(url: string | null): RepoRef | null {
  if (url === null) return null;
  let parsed: URL;
  try {
    parsed = new URL(url);
  } catch {
    return null;
  }
  if (parsed.protocol !== 'https:') return null;
  if (parsed.host !== 'github.com' && parsed.host !== 'www.github.com') return null;

  const [, owner = '', segment = ''] = parsed.pathname.split('/');
  const name = segment.replace(/\.git$/, '');
  if (!OWNER_PATTERN.test(owner) || !NAME_PATTERN.test(name)) return null;
  if (name === '.' || name === '..') return null;
  return { owner, name };
}

/** 'owner/name' małymi literami: klucz cache i porównań. */
export function repoKey(ref: RepoRef): string {
  return `${ref.owner}/${ref.name}`.toLowerCase();
}

/** Repo z listy projektów, w kolejności tablicy, każde raz. */
export function projectRepos(projects: readonly Project[]): RepoRef[] {
  const repos = new Map<string, RepoRef>();
  for (const project of sortProjects(projects)) {
    const ref = parseRepoRef(project.links.repo);
    if (ref !== null && !repos.has(repoKey(ref))) {
      repos.set(repoKey(ref), ref);
    }
  }
  return [...repos.values()];
}

export function commitTitle(message: string): string {
  const [first = '', ...rest] = message.split('\n').map((line) => line.trim());
  const pullNumber = MERGE_PATTERN.exec(first)?.[1];
  const mergedTitle = rest.find((line) => line !== '');
  const title =
    pullNumber !== undefined && mergedTitle !== undefined
      ? `${mergedTitle} (#${pullNumber})`
      : first;
  return title.slice(0, TITLE_LIMIT) || '(bez opisu)';
}

export function ciStateFor(sha: string, runs: readonly WorkflowRun[]): CiState | null {
  const latest = new Map<string, WorkflowRun>();
  for (const run of runs) {
    if (run.headSha !== sha) continue;
    const key = `${run.workflowId} ${run.event}`;
    const known = latest.get(key);
    if (known === undefined || run.runNumber > known.runNumber) {
      latest.set(key, run);
    }
  }

  const selected = [...latest.values()];
  if (selected.some((run) => FAILED_CONCLUSIONS.has(run.conclusion))) return 'failed';
  if (selected.some((run) => run.status !== 'completed')) return 'running';
  if (selected.some((run) => run.conclusion === 'success')) return 'passed';
  return null;
}

export function isStale(snapshot: GithubSnapshot | null, now: number): boolean {
  if (snapshot === null) return true;
  const age = now - snapshot.fetchedAt;
  return age < 0 || age >= GITHUB_STALE_MS;
}

/** 'HH:MM', czas lokalny. */
export function formatLocalTime(date: Date): string {
  const hours = String(date.getHours()).padStart(2, '0');
  const minutes = String(date.getMinutes()).padStart(2, '0');
  return `${hours}:${minutes}`;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

/** Liczba, z której da się zbudować poprawny `Date`. */
function isTimestamp(value: unknown): value is number {
  return typeof value === 'number' && !Number.isNaN(new Date(value).getTime());
}

function isCi(value: unknown): value is CiState | null {
  return value === null || value === 'passed' || value === 'failed' || value === 'running';
}

function parseCommit(value: unknown): GithubCommit | null {
  if (!isRecord(value)) return null;
  const { sha, title, date, ci } = value;
  if (typeof sha !== 'string' || !SHA_PATTERN.test(sha)) return null;
  if (typeof title !== 'string' || !isTimestamp(date) || !isCi(ci)) return null;
  return { sha, title, date, ci };
}

function parsePull(value: unknown): GithubPull | null {
  if (!isRecord(value)) return null;
  const { number, title, draft, ci } = value;
  if (typeof number !== 'number' || !Number.isSafeInteger(number) || number <= 0) return null;
  if (typeof title !== 'string' || typeof draft !== 'boolean' || !isCi(ci)) return null;
  return { number, title, draft, ci };
}

function parseList<T>(value: unknown, parseItem: (item: unknown) => T | null): T[] | null {
  if (!Array.isArray(value) || value.length > GITHUB_LIST_LIMIT) return null;
  const items: T[] = [];
  for (const raw of value) {
    const item = parseItem(raw);
    if (item === null) return null;
    items.push(item);
  }
  return items;
}

export function parseSnapshot(value: unknown): GithubSnapshot | null {
  if (!isRecord(value)) return null;
  const { fetchedAt, morePulls } = value;
  const commits = parseList(value.commits, parseCommit);
  const pulls = parseList(value.pulls, parsePull);
  if (!isTimestamp(fetchedAt) || typeof morePulls !== 'boolean') return null;
  if (commits === null || pulls === null) return null;
  return { fetchedAt, commits, pulls, morePulls };
}
