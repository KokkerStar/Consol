import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { RemoveResult } from '../app/projectService';

export function RemoveConfirm({
  name,
  onConfirm,
  onCancel,
}: {
  name: string;
  onConfirm: () => RemoveResult;
  onCancel: () => void;
}) {
  const [saveFailed, setSaveFailed] = useState(false);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const promptId = useId();

  useEffect(() => {
    cancelButtonRef.current?.focus();
  }, []);

  function handleConfirm() {
    setSaveFailed(false);
    const result = onConfirm();
    if (!result.ok) {
      setSaveFailed(true);
    }
  }

  function handleKeyDown(event: KeyboardEvent<HTMLDivElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onCancel();
    }
  }

  return (
    <div
      role="group"
      aria-labelledby={promptId}
      className="remove-confirm"
      onKeyDown={handleKeyDown}
    >
      <p id={promptId} className="remove-confirm__prompt">
        Usunąć projekt „{name}”? Tej operacji nie można cofnąć.
      </p>
      {saveFailed ? (
        <p role="alert" className="edit-form__alert">
          Nie udało się usunąć projektu. Spróbuj ponownie.
        </p>
      ) : null}
      <div className="remove-confirm__actions">
        <button type="button" className="btn btn--danger" onClick={handleConfirm}>
          Usuń projekt
        </button>
        <button
          ref={cancelButtonRef}
          type="button"
          className="btn btn--secondary"
          onClick={onCancel}
        >
          Anuluj
        </button>
      </div>
    </div>
  );
}
