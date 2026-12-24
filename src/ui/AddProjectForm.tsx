import { useRef, useState, type FormEvent } from 'react';
import type { AddResult } from '../app/projectService';
import type { NameError } from '../domain/createProject';
import { LIMITS } from '../domain/project';
import { PlusIcon } from './icons';
import { useReturnFocusToMain } from './useReturnFocusToMain';

function formatNameError(error: NameError): string {
  if (error === 'empty') {
    return 'Podaj nazwę projektu.';
  }
  return `Za długi tekst (maks. ${LIMITS.name} znaków).`;
}

export function AddProjectForm({ onAdd }: { onAdd: (name: string) => AddResult }) {
  const [name, setName] = useState('');
  const [fieldError, setFieldError] = useState<NameError | null>(null);
  const [saveFailed, setSaveFailed] = useState(false);
  const inputRef = useRef<HTMLInputElement>(null);
  const formRef = useRef<HTMLFormElement>(null);
  useReturnFocusToMain(formRef);

  const inputId = 'add-project-name';
  const errorId = 'add-project-error';

  function handleSubmit(event: FormEvent<HTMLFormElement>) {
    event.preventDefault();
    const result = onAdd(name);
    if (result.ok) {
      setName('');
      setFieldError(null);
      setSaveFailed(false);
      inputRef.current?.focus();
      return;
    }
    if (result.reason === 'invalid') {
      setFieldError(result.error);
      setSaveFailed(false);
      inputRef.current?.focus();
      return;
    }
    setFieldError(null);
    setSaveFailed(true);
  }

  return (
    <form
      ref={formRef}
      className="add-form"
      noValidate
      aria-label="Dodaj projekt"
      onSubmit={handleSubmit}
    >
      <label className="add-form__label" htmlFor={inputId}>
        Nowy projekt
      </label>
      <div className="add-form__row">
        <input
          ref={inputRef}
          id={inputId}
          name="name"
          type="text"
          maxLength={LIMITS.name}
          autoComplete="off"
          className="edit-form__control add-form__input"
          value={name}
          aria-invalid={fieldError ? 'true' : undefined}
          aria-describedby={fieldError ? errorId : undefined}
          onChange={(event) => setName(event.target.value)}
        />
        <button type="submit" className="btn btn--primary add-form__submit" aria-label="Dodaj">
          <PlusIcon />
        </button>
      </div>
      {fieldError ? (
        <p id={errorId} className="edit-form__error">
          {formatNameError(fieldError)}
        </p>
      ) : null}
      {saveFailed ? (
        <p role="alert" className="edit-form__alert">
          Nie udało się dodać projektu. Spróbuj ponownie.
        </p>
      ) : null}
    </form>
  );
}
