import { useRef } from 'react';
import { useReturnFocusToMain } from './useReturnFocusToMain';

export function ShowAllButton({ label, onClick }: { label: string; onClick: () => void }) {
  const buttonRef = useRef<HTMLButtonElement>(null);
  useReturnFocusToMain(buttonRef);

  return (
    <button ref={buttonRef} type="button" className="btn btn--secondary" onClick={onClick}>
      {label}
    </button>
  );
}
