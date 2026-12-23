import { useId } from 'react';
import type { GithubEntry, RepoError } from '../app/githubService';
import { formatLocalTime, type CiState, type GithubSnapshot, type RepoRef } from '../domain/github';
import { formatLocalDate } from '../domain/projectEdit';

const ERROR_TEXTS: Record<RepoError, string> = {
  notFound: 'Nie znaleziono repo. Jest prywatne albo adres jest błędny.',
  network: 'Brak połączenia z GitHubem.',
  failed: 'GitHub zwrócił błąd. Spróbuj ponownie później.',
};

const CI_LABELS: Record<CiState, string> = {
  passed: 'CI OK',
  failed: 'CI: błąd',
  running: 'CI w toku',
};

function CiBadge({ ci }: { ci: CiState | null }) {
  return ci === null ? null : (
    <span className={`github__badge github__badge--${ci}`}>{CI_LABELS[ci]}</span>
  );
}

function GithubLink({ href, children }: { href: string; children: string }) {
  return (
    <a className="github__link" href={href} target="_blank" rel="noopener noreferrer">
      {children}
    </a>
  );
}

function SnapshotView({ repoUrl, snapshot }: { repoUrl: string; snapshot: GithubSnapshot }) {
  const fetchedAt = new Date(snapshot.fetchedAt);
  return (
    <>
      <h4 className="github__subtitle">Otwarte PR-y</h4>
      {snapshot.pulls.length > 0 ? (
        <ul className="card__changes-list">
          {snapshot.pulls.map((pull) => (
            <li key={pull.number} className="github__item">
              <GithubLink href={`${repoUrl}/pull/${pull.number}`}>
                {`#${pull.number} ${pull.title}`}
              </GithubLink>{' '}
              {pull.draft ? (
                <span className="github__badge github__badge--draft">szkic</span>
              ) : null}{' '}
              <CiBadge ci={pull.ci} />
            </li>
          ))}
        </ul>
      ) : (
        <p className="github__note">Brak otwartych PR-ów</p>
      )}
      {snapshot.morePulls ? (
        <p className="github__more">
          <GithubLink href={`${repoUrl}/pulls`}>Wszystkie PR-y</GithubLink>
        </p>
      ) : null}

      <h4 className="github__subtitle">Ostatnie commity</h4>
      {snapshot.commits.length > 0 ? (
        <ul className="card__changes-list">
          {snapshot.commits.map((commit) => {
            const date = formatLocalDate(new Date(commit.date));
            return (
              <li key={commit.sha} className="github__item">
                <time className="card__change-date github__date" dateTime={date}>
                  {date}
                </time>{' '}
                <GithubLink href={`${repoUrl}/commit/${commit.sha}`}>{commit.title}</GithubLink>{' '}
                <CiBadge ci={commit.ci} />
              </li>
            );
          })}
        </ul>
      ) : (
        <p className="github__note">Brak commitów</p>
      )}

      <p className="github__note github__fetched">
        Stan z{' '}
        <time dateTime={fetchedAt.toISOString()}>
          {`${formatLocalDate(fetchedAt)} ${formatLocalTime(fetchedAt)}`}
        </time>
      </p>
    </>
  );
}

export function GithubSection({ repo, entry }: { repo: RepoRef; entry: GithubEntry | null }) {
  const headingId = useId();
  const snapshot = entry?.snapshot ?? null;
  const error = entry?.error ?? null;

  return (
    <section className="card__changes github" aria-labelledby={headingId}>
      <h3 id={headingId} className="card__section-title">
        GitHub
      </h3>
      {error !== null ? <p className="github__error">{ERROR_TEXTS[error]}</p> : null}
      {snapshot !== null ? (
        <SnapshotView
          repoUrl={`https://github.com/${repo.owner}/${repo.name}`}
          snapshot={snapshot}
        />
      ) : error === null ? (
        <p className="github__note">Brak pobranych danych.</p>
      ) : null}
    </section>
  );
}
