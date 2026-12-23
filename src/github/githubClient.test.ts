import { describe, expect, it, vi } from 'vitest';
import { createGithubClient } from './githubClient';

const NOW = 1_000_000;
const BASE = 'https://api.github.com/repos/KokkerStar/Consol';
const ref = { owner: 'KokkerStar', name: 'Consol' };
const sha = (letter: string) => letter.repeat(40);

const commits = [
  {
    sha: sha('a'),
    commit: {
      message: 'Merge pull request #11 from x/y\n\nfeat: backup',
      committer: { date: '2026-12-23T22:40:29Z' },
    },
  },
];
const pull = (number: number) => ({
  number,
  title: `PR ${number}`,
  draft: number === 12,
  head: { sha: sha('b') },
});
const run = {
  workflow_id: 1,
  event: 'pull_request',
  run_number: 1,
  head_sha: sha('b'),
  status: 'completed',
  conclusion: 'success',
};
const json = (body: unknown) => () => Response.json(body);
const status =
  (code: number, headers: Record<string, string> = {}) =>
  () =>
    new Response('{}', { status: code, headers });

type Reply = () => Response | Promise<Response>;

/** Odpowiada kolejno: commity, PR-y, przebiegi CI. */
function setup(...overrides: (Reply | undefined)[]) {
  const defaults: Reply[] = [json(commits), json([pull(12)]), json({ workflow_runs: [run] })];
  const replies = defaults.map((reply, i) => overrides[i] ?? reply);
  let active = 0;
  let next = 0;
  const fetchMock = vi.fn<typeof fetch>(async () => {
    active += 1;
    expect(active).toBe(1);
    await Promise.resolve();
    active -= 1;
    return replies[next++]!();
  });
  const client = createGithubClient({ fetch: fetchMock, now: () => NOW });
  return { fetchMock, load: () => client.fetchSnapshot(ref) };
}

describe('createGithubClient', () => {
  it('builds a snapshot from three plain requests sent one by one', async () => {
    const { fetchMock, load } = setup();
    expect(await load()).toEqual({
      ok: true,
      snapshot: {
        fetchedAt: NOW,
        commits: [
          {
            sha: sha('a'),
            title: 'feat: backup (#11)',
            date: Date.UTC(2026, 11, 23, 22, 40, 29),
            ci: null,
          },
        ],
        pulls: [{ number: 12, title: 'PR 12', draft: true, ci: 'passed' }],
        morePulls: false,
      },
    });
    expect(fetchMock.mock.calls.map(([url]) => url)).toEqual([
      `${BASE}/commits?per_page=3`,
      `${BASE}/pulls?state=open&per_page=4`,
      `${BASE}/actions/runs?per_page=30&exclude_pull_requests=true`,
    ]);
    for (const [, init] of fetchMock.mock.calls) {
      expect(init?.credentials).toBe('omit');
      expect(init?.headers).toBeUndefined();
      expect(init?.signal).toBeInstanceOf(AbortSignal);
    }
  });

  it('keeps three pull requests and marks that there are more', async () => {
    const { load } = setup(undefined, json([15, 14, 13, 12].map(pull)));
    expect(await load()).toMatchObject({
      snapshot: { pulls: [{ number: 15 }, { number: 14 }, { number: 13 }], morePulls: true },
    });
  });

  it('accepts an empty repo', async () => {
    const { load } = setup(status(409));
    expect(await load()).toMatchObject({ ok: true, snapshot: { commits: [] } });
  });

  it.each<[string, Reply, object]>([
    ['404', status(404), { reason: 'notFound' }],
    ['a plain 403', status(403), { reason: 'failed' }],
    ['500', status(500), { reason: 'failed' }],
    ['broken JSON', () => new Response('<html>'), { reason: 'failed' }],
    ['an unexpected shape', json([{ sha: 'x' }]), { reason: 'failed' }],
    ['no network', () => Promise.reject(new TypeError('fetch')), { reason: 'network' }],
    [
      'a timeout',
      () => Promise.reject(new DOMException('timeout', 'TimeoutError')),
      { reason: 'network' },
    ],
    [
      'a spent limit',
      status(403, { 'x-ratelimit-remaining': '0', 'x-ratelimit-reset': '5000' }),
      { reason: 'rateLimited', until: 5_000_000 },
    ],
    [
      'retry-after',
      status(403, { 'retry-after': '30', 'x-ratelimit-reset': '5000' }),
      { reason: 'rateLimited', until: NOW + 30_000 },
    ],
    ['429 without headers', status(429), { reason: 'rateLimited', until: NOW + 60_000 }],
  ])('reports %s', async (_, reply, expected) => {
    expect(await setup(reply).load()).toEqual({ ok: false, ...expected });
  });

  it('stops at the first failed request', async () => {
    const { fetchMock, load } = setup(undefined, status(500));
    expect(await load()).toEqual({ ok: false, reason: 'failed' });
    expect(fetchMock).toHaveBeenCalledTimes(2);
  });
});
