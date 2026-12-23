import {
  ciStateFor,
  commitTitle,
  GITHUB_LIST_LIMIT,
  parseSnapshot,
  type GithubSnapshot,
  type RepoRef,
  type WorkflowRun,
} from '../domain/github';

export type GithubFetchResult =
  | { ok: true; snapshot: GithubSnapshot }
  | { ok: false; reason: 'notFound' | 'network' | 'failed' }
  /** `until`: epoch ms */
  | { ok: false; reason: 'rateLimited'; until: number };

export type GithubClient = {
  /** Nigdy nie odrzuca Promise. */
  fetchSnapshot(ref: RepoRef): Promise<GithubFetchResult>;
};

type Failure = Extract<GithubFetchResult, { ok: false }>;
type JsonResult = { ok: true; body: unknown } | Failure;

/** Oczekiwany kształt odpowiedzi; nic go nie gwarantuje, dlatego wynik sprawdza `parseSnapshot`. */
type ApiCommit = { sha: string; commit: { message: string; committer: { date: string } } };
type ApiPull = { number: number; title: string; draft: boolean; head: { sha: string } };
type ApiRun = {
  workflow_id: number;
  event: string;
  run_number: number;
  head_sha: string;
  status: string;
  conclusion: string | null;
};

const TIMEOUT_MS = 10_000;
const DEFAULT_WAIT_MS = 60_000;

function numericHeader(response: Response, name: string): number | null {
  const value = response.headers.get(name);
  return value !== null && /^\d+$/.test(value) ? Number(value) : null;
}

function isRateLimited(response: Response): boolean {
  if (response.status === 429) return true;
  return (
    response.status === 403 &&
    (response.headers.get('x-ratelimit-remaining') === '0' || response.headers.has('retry-after'))
  );
}

function blockedUntil(response: Response, now: number): number {
  const retryAfter = numericHeader(response, 'retry-after');
  if (retryAfter !== null) return now + retryAfter * 1000;
  const reset = numericHeader(response, 'x-ratelimit-reset');
  if (reset !== null) return reset * 1000;
  return now + DEFAULT_WAIT_MS;
}

function toWorkflowRun(run: ApiRun): WorkflowRun {
  return {
    workflowId: run.workflow_id,
    event: run.event,
    runNumber: run.run_number,
    headSha: run.head_sha,
    status: run.status,
    conclusion: run.conclusion,
  };
}

/** Rzuca albo zwraca null, gdy odpowiedzi mają nieoczekiwany kształt. */
function buildSnapshot(
  bodies: { commits: unknown; pulls: unknown; runs: unknown },
  fetchedAt: number,
): GithubSnapshot | null {
  const commits = bodies.commits as ApiCommit[];
  const pulls = bodies.pulls as ApiPull[];
  const runs = (bodies.runs as { workflow_runs: ApiRun[] }).workflow_runs.map(toWorkflowRun);
  return parseSnapshot({
    fetchedAt,
    commits: commits.map(({ sha, commit }) => ({
      sha,
      title: commitTitle(commit.message),
      date: Date.parse(commit.committer.date),
      ci: ciStateFor(sha, runs),
    })),
    pulls: pulls.slice(0, GITHUB_LIST_LIMIT).map(({ number, title, draft, head }) => ({
      number,
      title: commitTitle(title),
      draft,
      ci: ciStateFor(head.sha, runs),
    })),
    morePulls: pulls.length > GITHUB_LIST_LIMIT,
  });
}

export function createGithubClient(deps: {
  fetch: typeof fetch;
  now: () => number;
}): GithubClient {
  async function getJson(url: string, emptyRepoBody?: unknown): Promise<JsonResult> {
    try {
      const response = await deps.fetch(url, {
        credentials: 'omit',
        signal: AbortSignal.timeout(TIMEOUT_MS),
      });
      if (response.ok) return { ok: true, body: await response.json() };
      if (response.status === 409 && emptyRepoBody !== undefined) {
        return { ok: true, body: emptyRepoBody };
      }
      if (isRateLimited(response)) {
        return { ok: false, reason: 'rateLimited', until: blockedUntil(response, deps.now()) };
      }
      return { ok: false, reason: response.status === 404 ? 'notFound' : 'failed' };
    } catch (error) {
      // Zły JSON to błąd odpowiedzi; reszta to brak sieci albo limit czasu.
      return { ok: false, reason: error instanceof SyntaxError ? 'failed' : 'network' };
    }
  }

  return {
    async fetchSnapshot({ owner, name }: RepoRef): Promise<GithubFetchResult> {
      const base = `https://api.github.com/repos/${owner}/${name}`;
      // Po kolei, nie równolegle: tak zaleca GitHub, a pierwszy błąd oszczędza limit.
      const commits = await getJson(`${base}/commits?per_page=${GITHUB_LIST_LIMIT}`, []);
      if (!commits.ok) return commits;
      const pulls = await getJson(`${base}/pulls?state=open&per_page=${GITHUB_LIST_LIMIT + 1}`);
      if (!pulls.ok) return pulls;
      const runs = await getJson(`${base}/actions/runs?per_page=30&exclude_pull_requests=true`);
      if (!runs.ok) return runs;

      let snapshot: GithubSnapshot | null;
      try {
        snapshot = buildSnapshot(
          { commits: commits.body, pulls: pulls.body, runs: runs.body },
          deps.now(),
        );
      } catch {
        snapshot = null;
      }
      return snapshot === null ? { ok: false, reason: 'failed' } : { ok: true, snapshot };
    },
  };
}
