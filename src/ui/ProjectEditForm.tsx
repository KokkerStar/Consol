import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import type { UpdateResult } from '../app/projectService';
import {
  LIMITS,
  STATUS_LABELS,
  STATUS_ORDER,
  type Project,
  type ProjectStatus,
} from '../domain/project';
import {
  toEditInput,
  type EditError,
  type EditErrors,
  type EditField,
  type ProjectEditInput,
} from '../domain/projectEdit';

const FIELD_ORDER: readonly EditField[] = [
  'stage',
  'nextStep',
  'repo',
  'pr',
  'deploy',
  'notes',
  'newChange',
];

const TEXT_FIELD_LIMITS: Partial<Record<EditField, number>> = {
  stage: LIMITS.stage,
  nextStep: LIMITS.nextStep,
  notes: LIMITS.notes,
  newChange: LIMITS.changeText,
};

function formatFieldError(field: EditField, error: EditError): string {
  if (error === 'notHttps') {
    return 'Adres musi zaczynać się od https://';
  }
  const limit = TEXT_FIELD_LIMITS[field] ?? 0;
  return `Za długi tekst (maks. ${limit} znaków).`;
}

export function ProjectEditForm({
  project,
  removed,
  onSave,
  onDone,
}: {
  project: Project;
  removed: boolean;
  onSave: (input: ProjectEditInput) => UpdateResult;
  onDone: () => void;
}) {
  const [values, setValues] = useState<ProjectEditInput>(() => toEditInput(project));
  const [errors, setErrors] = useState<EditErrors>({});
  const [saveFailed, setSaveFailed] = useState(false);
  const statusRef = useRef<HTMLSelectElement>(null);

  useEffect(() => {
    statusRef.current?.focus();
  }, []);

  const fieldId = (name: string) => `edit-${project.id}-${name}`;
  const errorId = (name: EditField) => `edit-${project.id}-${name}-error`;

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    if (removed) {
      return;
    }
    const result = onSave(values);
    if (result.ok) {
      onDone();
      return;
    }
    if (result.reason === 'invalid') {
      setErrors(result.errors);
      setSaveFailed(false);
      const firstInvalid = FIELD_ORDER.find((field) => result.errors[field] !== undefined);
      if (firstInvalid) {
        document.getElementById(fieldId(firstInvalid))?.focus();
      }
      return;
    }
    if (result.reason === 'notFound') {
      setErrors({});
      setSaveFailed(false);
      return;
    }
    setErrors({});
    setSaveFailed(true);
  }

  function handleKeyDown(event: KeyboardEvent<HTMLFormElement>) {
    if (event.key === 'Escape') {
      event.preventDefault();
      onDone();
    }
  }

  function updateLink(key: 'repo' | 'pr' | 'deploy', value: string) {
    setValues((prev) => ({
      ...prev,
      links: { ...prev.links, [key]: value },
    }));
  }

  return (
    <form
      className="edit-form"
      noValidate
      aria-label={`Edycja: ${project.name}`}
      onSubmit={handleSubmit}
      onKeyDown={handleKeyDown}
    >
      <div className="edit-form__field">
        <label className="edit-form__label" htmlFor={fieldId('status')}>
          Status
        </label>
        <select
          ref={statusRef}
          id={fieldId('status')}
          name="status"
          className="edit-form__control"
          value={values.status}
          onChange={(event) =>
            setValues((prev) => ({ ...prev, status: event.target.value as ProjectStatus }))
          }
        >
          {STATUS_ORDER.map((status) => (
            <option key={status} value={status}>
              {STATUS_LABELS[status]}
            </option>
          ))}
        </select>
      </div>

      <div className="edit-form__field">
        <label className="edit-form__label" htmlFor={fieldId('stage')}>
          Etap
        </label>
        <input
          id={fieldId('stage')}
          name="stage"
          type="text"
          autoComplete="off"
          maxLength={LIMITS.stage}
          className="edit-form__control"
          value={values.stage}
          aria-invalid={errors.stage ? 'true' : undefined}
          aria-describedby={errors.stage ? errorId('stage') : undefined}
          onChange={(event) => setValues((prev) => ({ ...prev, stage: event.target.value }))}
        />
        {errors.stage ? (
          <p id={errorId('stage')} className="edit-form__error">
            {formatFieldError('stage', errors.stage)}
          </p>
        ) : null}
      </div>

      <div className="edit-form__field">
        <label className="edit-form__label" htmlFor={fieldId('nextStep')}>
          Następny krok
        </label>
        <input
          id={fieldId('nextStep')}
          name="nextStep"
          type="text"
          autoComplete="off"
          maxLength={LIMITS.nextStep}
          className="edit-form__control"
          value={values.nextStep}
          aria-invalid={errors.nextStep ? 'true' : undefined}
          aria-describedby={errors.nextStep ? errorId('nextStep') : undefined}
          onChange={(event) => setValues((prev) => ({ ...prev, nextStep: event.target.value }))}
        />
        {errors.nextStep ? (
          <p id={errorId('nextStep')} className="edit-form__error">
            {formatFieldError('nextStep', errors.nextStep)}
          </p>
        ) : null}
      </div>

      <div className="edit-form__field">
        <label className="edit-form__label" htmlFor={fieldId('repo')}>
          Repo
        </label>
        <input
          id={fieldId('repo')}
          name="repo"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://…"
          className="edit-form__control"
          value={values.links.repo}
          aria-invalid={errors.repo ? 'true' : undefined}
          aria-describedby={errors.repo ? errorId('repo') : undefined}
          onChange={(event) => updateLink('repo', event.target.value)}
        />
        {errors.repo ? (
          <p id={errorId('repo')} className="edit-form__error">
            {formatFieldError('repo', errors.repo)}
          </p>
        ) : null}
      </div>

      <div className="edit-form__field">
        <label className="edit-form__label" htmlFor={fieldId('pr')}>
          PR
        </label>
        <input
          id={fieldId('pr')}
          name="pr"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://…"
          className="edit-form__control"
          value={values.links.pr}
          aria-invalid={errors.pr ? 'true' : undefined}
          aria-describedby={errors.pr ? errorId('pr') : undefined}
          onChange={(event) => updateLink('pr', event.target.value)}
        />
        {errors.pr ? (
          <p id={errorId('pr')} className="edit-form__error">
            {formatFieldError('pr', errors.pr)}
          </p>
        ) : null}
      </div>

      <div className="edit-form__field">
        <label className="edit-form__label" htmlFor={fieldId('deploy')}>
          Wdrożenie
        </label>
        <input
          id={fieldId('deploy')}
          name="deploy"
          type="text"
          inputMode="url"
          autoComplete="off"
          spellCheck={false}
          placeholder="https://…"
          className="edit-form__control"
          value={values.links.deploy}
          aria-invalid={errors.deploy ? 'true' : undefined}
          aria-describedby={errors.deploy ? errorId('deploy') : undefined}
          onChange={(event) => updateLink('deploy', event.target.value)}
        />
        {errors.deploy ? (
          <p id={errorId('deploy')} className="edit-form__error">
            {formatFieldError('deploy', errors.deploy)}
          </p>
        ) : null}
      </div>

      <div className="edit-form__field">
        <label className="edit-form__label" htmlFor={fieldId('notes')}>
          Notatki
        </label>
        <textarea
          id={fieldId('notes')}
          name="notes"
          maxLength={LIMITS.notes}
          rows={3}
          className="edit-form__control edit-form__textarea"
          value={values.notes}
          aria-invalid={errors.notes ? 'true' : undefined}
          aria-describedby={errors.notes ? errorId('notes') : undefined}
          onChange={(event) => setValues((prev) => ({ ...prev, notes: event.target.value }))}
        />
        {errors.notes ? (
          <p id={errorId('notes')} className="edit-form__error">
            {formatFieldError('notes', errors.notes)}
          </p>
        ) : null}
      </div>

      <div className="edit-form__field">
        <label className="edit-form__label" htmlFor={fieldId('newChange')}>
          Nowy wpis w Ostatnich zmianach
        </label>
        <input
          id={fieldId('newChange')}
          name="newChange"
          type="text"
          autoComplete="off"
          maxLength={LIMITS.changeText}
          className="edit-form__control"
          value={values.newChange}
          aria-invalid={errors.newChange ? 'true' : undefined}
          aria-describedby={errors.newChange ? errorId('newChange') : undefined}
          onChange={(event) => setValues((prev) => ({ ...prev, newChange: event.target.value }))}
        />
        {errors.newChange ? (
          <p id={errorId('newChange')} className="edit-form__error">
            {formatFieldError('newChange', errors.newChange)}
          </p>
        ) : null}
      </div>

      {removed ? (
        <p role="alert" className="edit-form__alert">
          Ten projekt usunięto w innym oknie. Zmian nie da się zapisać. Skopiuj potrzebny tekst,
          zanim zamkniesz formularz.
        </p>
      ) : saveFailed ? (
        <p role="alert" className="edit-form__alert">
          Nie udało się zapisać zmian. Spróbuj ponownie.
        </p>
      ) : null}

      <div className="edit-form__actions">
        {removed ? (
          <button type="button" className="btn btn--secondary" onClick={onDone}>
            Zamknij
          </button>
        ) : (
          <>
            <button type="submit" className="btn btn--primary">
              Zapisz
            </button>
            <button type="button" className="btn btn--secondary" onClick={onDone}>
              Anuluj
            </button>
          </>
        )}
      </div>
    </form>
  );
}
