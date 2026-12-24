import { useEffect, useLayoutEffect, useRef, useState } from 'react';
import { formatLocalTime } from '../domain/github';

/** `setTimeout` z dłuższym opóźnieniem odpala od razu. */
const MAX_TIMEOUT = 2 ** 31 - 1;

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
  const [now, setNow] = useState(() => Date.now());
  const buttonRef = useRef<HTMLButtonElement>(null);

  useEffect(() => {
    if (blockedUntil === null || blockedUntil <= now) return;
    const delay = Math.min(blockedUntil - Date.now(), MAX_TIMEOUT);
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [blockedUntil, now]);

  // Layout effect: sprzątanie działa, zanim przycisk zniknie z DOM i zgubi fokus.
  useLayoutEffect(() => {
    const button = buttonRef.current;
    return () => {
      if (button !== null && button === document.activeElement) {
        button.closest<HTMLElement>('[role="dialog"]')?.focus({ preventScroll: true });
      }
    };
  }, []);

  return (
    <section aria-label="GitHub" className="github-bar">
      <button
        ref={buttonRef}
        type="button"
        className="btn btn--secondary"
        aria-disabled={loading ? true : undefined}
        onClick={loading ? undefined : onRefresh}
      >
        {loading ? 'Pobieram dane…' : 'Odśwież dane z GitHuba'}
      </button>
      {blockedUntil !== null && now < blockedUntil ? (
        <p className="github-bar__limit">
          Limit zapytań GitHuba. Kolejna próba możliwa po {formatLocalTime(new Date(blockedUntil))}.
        </p>
      ) : null}
    </section>
  );
}
