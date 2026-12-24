import { useEffect, useState } from 'react';
import { formatLocalTime } from '../domain/github';

/** `setTimeout` z dłuższym opóźnieniem odpala od razu. */
const MAX_TIMEOUT = 2 ** 31 - 1;

export function GithubLimit({
  blockedUntil,
}: {
  /** Limit GitHuba (epoch ms); null = brak. */
  blockedUntil: number | null;
}) {
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (blockedUntil === null || blockedUntil <= now) return;
    const delay = Math.min(blockedUntil - Date.now(), MAX_TIMEOUT);
    const timer = setTimeout(() => setNow(Date.now()), delay);
    return () => clearTimeout(timer);
  }, [blockedUntil, now]);

  if (blockedUntil === null || now >= blockedUntil) return null;
  return (
    <p className="github-limit">
      Limit zapytań GitHuba. Kolejna próba możliwa po {formatLocalTime(new Date(blockedUntil))}.
    </p>
  );
}
