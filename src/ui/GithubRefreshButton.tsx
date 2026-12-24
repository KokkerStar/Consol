import { useRef } from 'react';
import { RefreshIcon } from './icons';
import { useReturnFocusToMain } from './useReturnFocusToMain';

export function GithubRefreshButton({
  loading,
  onRefresh,
}: {
  loading: boolean;
  onRefresh: () => void;
}) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useReturnFocusToMain(buttonRef);

  return (
    <button
      ref={buttonRef}
      type="button"
      className="icon-button github-refresh"
      aria-label={loading ? 'Pobieram dane…' : 'Odśwież dane z GitHuba'}
      aria-disabled={loading ? true : undefined}
      onClick={loading ? undefined : onRefresh}
    >
      <RefreshIcon />
    </button>
  );
}
