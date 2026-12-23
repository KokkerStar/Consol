import { useEffect, useId, useRef, useState, type ChangeEvent, type KeyboardEvent } from 'react';
import type { ExportResult, ImportResult } from '../app/projectService';
import { parseBackup, type BackupError, type ConsolBackup } from '../domain/backup';
import type { Project } from '../domain/project';
import { formatLocalDate } from '../domain/projectEdit';

type PanelError = BackupError | 'fileUnreadable' | 'readFailed' | 'saveFailed' | 'editing';

const ERROR_TEXTS: Record<PanelError, string> = {
  notBackup: 'To nie jest plik kopii Consola.',
  newerVersion: 'Ta kopia pochodzi z nowszej wersji Consola. Odśwież stronę i spróbuj ponownie.',
  invalidData: 'Kopia jest uszkodzona. Nic nie zaimportowano.',
  fileUnreadable: 'Nie udało się odczytać pliku. Spróbuj ponownie.',
  readFailed: 'Nie udało się utworzyć kopii, bo zapis w przeglądarce jest nieczytelny.',
  saveFailed: 'Nie udało się zapisać kopii w przeglądarce. Spróbuj ponownie.',
  editing: 'Najpierw zapisz albo zamknij otwarte formularze edycji.',
};

function formatPreview(backup: ConsolBackup, boardCount: number | null): string {
  const date = formatLocalDate(new Date(backup.exportedAt));
  const effect =
    boardCount === null
      ? 'Import zastąpi nieczytelny zapis w tej przeglądarce.'
      : `Import zastąpi wszystkie projekty na tablicy (teraz: ${boardCount}).`;
  return `Kopia z ${date}, liczba projektów: ${backup.projects.length}. ${effect} Tej operacji nie można cofnąć.`;
}

export function BackupPanel({
  boardCount,
  editing,
  onExport,
  onImport,
  onAttempt,
}: {
  /** null = stan error */
  boardCount: number | null;
  /** W tym oknie jest otwarty formularz edycji. */
  editing: boolean;
  onExport: () => ExportResult;
  onImport: (projects: readonly Project[]) => ImportResult;
  /** Próba importu, po której wcześniejszy komunikat aplikacji jest nieaktualny. */
  onAttempt: () => void;
}) {
  const [preview, setPreview] = useState<ConsolBackup | null>(null);
  const [error, setError] = useState<PanelError | null>(null);
  const inputRef = useRef<HTMLInputElement>(null);
  const importButtonRef = useRef<HTMLButtonElement>(null);
  const cancelButtonRef = useRef<HTMLButtonElement>(null);
  const lastReadRef = useRef(0);
  const promptId = useId();

  useEffect(() => {
    if (preview !== null) {
      cancelButtonRef.current?.focus();
    }
  }, [preview]);

  function handleExport() {
    if (boardCount === null) {
      return;
    }
    const result = onExport();
    setError(result.ok ? null : result.reason);
  }

  async function handleFileChange(event: ChangeEvent<HTMLInputElement>) {
    const input = event.currentTarget;
    const file = input.files?.[0];
    // Bez czyszczenia ponowny wybór tego samego pliku nie wywołałby zdarzenia change.
    input.value = '';
    if (!file) {
      return;
    }

    lastReadRef.current += 1;
    const readId = lastReadRef.current;
    setPreview(null);
    setError(null);
    onAttempt();

    let text: string | null;
    try {
      text = await file.text();
    } catch {
      text = null;
    }
    if (readId !== lastReadRef.current) {
      return;
    }

    if (text === null) {
      showFileError('fileUnreadable');
      return;
    }
    const result = parseBackup(text);
    if (!result.ok) {
      showFileError(result.error);
      return;
    }
    setError(null);
    setPreview(result.backup);
  }

  function showFileError(fileError: PanelError) {
    setError(fileError);
    // Wybór pliku mógł zamknąć podgląd, w którym był fokus.
    importButtonRef.current?.focus();
  }

  function handleCancel() {
    setPreview(null);
    setError(null);
    importButtonRef.current?.focus();
  }

  function handleConfirm(backup: ConsolBackup) {
    if (editing) {
      onAttempt();
      setError('editing');
      return;
    }
    const result = onImport(backup.projects);
    if (!result.ok) {
      setError(result.reason);
      return;
    }
    setPreview(null);
    setError(null);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLElement>) {
    if (event.key === 'Escape' && preview !== null) {
      event.preventDefault();
      handleCancel();
    }
  }

  return (
    <section aria-label="Kopia danych" className="backup" onKeyDown={handleKeyDown}>
      <div className="backup__actions">
        <button
          type="button"
          className="btn btn--secondary"
          aria-disabled={boardCount === null ? true : undefined}
          onClick={handleExport}
        >
          Eksportuj kopię
        </button>
        <button
          ref={importButtonRef}
          type="button"
          className="btn btn--secondary"
          onClick={() => inputRef.current?.click()}
        >
          Importuj kopię
        </button>
        <input
          ref={inputRef}
          type="file"
          accept=".json,application/json"
          aria-label="Plik kopii"
          hidden
          onChange={handleFileChange}
        />
      </div>

      {error !== null ? (
        <p role="alert" className="edit-form__alert">
          {ERROR_TEXTS[error]}
        </p>
      ) : null}

      {preview !== null ? (
        <div role="group" aria-labelledby={promptId} className="remove-confirm">
          <p id={promptId} className="remove-confirm__prompt">
            {formatPreview(preview, boardCount)}
          </p>
          <div className="remove-confirm__actions">
            <button
              type="button"
              className="btn btn--danger"
              onClick={() => handleConfirm(preview)}
            >
              Zastąp projekty
            </button>
            <button
              ref={cancelButtonRef}
              type="button"
              className="btn btn--secondary"
              onClick={handleCancel}
            >
              Anuluj
            </button>
          </div>
        </div>
      ) : null}
    </section>
  );
}
