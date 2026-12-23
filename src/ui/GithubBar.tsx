import { formatLocalTime } from '../domain/github';

export function GithubBar({
  loading,
  blockedUntil,
  onRefresh,
}: {
  loading: boolean;
  /** Limit GitHuba (epoch ms); null = brak. */
  blockedUntil: number | null;
  onRefresh: () => void;
}) {
  return (
    <section aria-label="GitHub" className="github-bar">
      <button
        type="button"
        className="btn btn--secondary"
        aria-disabled={loading ? true : undefined}
        onClick={loading ? undefined : onRefresh}
      >
        {loading ? 'Pobieram dane…' : 'Odśwież dane z GitHuba'}
      </button>
      {blockedUntil !== null ? (
        <p className="github-bar__limit">
          Limit zapytań GitHuba. Kolejna próba możliwa po {formatLocalTime(new Date(blockedUntil))}.
        </p>
      ) : null}
    </section>
  );
}
