import { useEffect, useId, useRef, useState, type KeyboardEvent } from 'react';
import type { GithubSnapshot, RepoRef } from '../domain/github';
import type { Project } from '../domain/project';
import { buildPrompt, PROMPT_ROLES, reviewPull, type PromptRole } from '../domain/prompts';
import { copyText } from './copyText';

const MESSAGE_MS = 4000;

type CopyResult =
  { kind: 'copied'; label: string } | { kind: 'failed'; text: string; button: HTMLButtonElement };

function roleLabel(role: PromptRole, pull: number | null): string {
  switch (role) {
    case 'architect':
      return 'Architekt';
    case 'builder':
      return 'Budowniczy';
    case 'review':
      return pull === null ? 'Review' : `Review PR #${pull}`;
  }
}

export function PromptSection({
  project,
  repo,
  snapshot,
}: {
  project: Project;
  repo: RepoRef;
  snapshot: GithubSnapshot | null;
}) {
  const [result, setResult] = useState<CopyResult | null>(null);
  const lastClickRef = useRef(0);
  const timerRef = useRef<number | undefined>(undefined);
  const fieldRef = useRef<HTMLTextAreaElement>(null);
  const headingId = useId();
  const fieldId = useId();
  const pull = reviewPull(repo, project.links.pr, snapshot);

  useEffect(
    () => () => {
      lastClickRef.current += 1;
      window.clearTimeout(timerRef.current);
    },
    [],
  );

  useEffect(() => {
    if (result?.kind === 'failed') {
      fieldRef.current?.focus();
      fieldRef.current?.select();
    }
  }, [result]);

  async function handleCopy(role: PromptRole, button: HTMLButtonElement) {
    const click = ++lastClickRef.current;
    const text = buildPrompt(role, { project, repo, pull });
    const label = roleLabel(role, pull);
    const copied = await copyText(text);
    if (click !== lastClickRef.current) return;

    window.clearTimeout(timerRef.current);
    if (copied) {
      setResult({ kind: 'copied', label });
      timerRef.current = window.setTimeout(() => setResult(null), MESSAGE_MS);
    } else {
      setResult({ kind: 'failed', text, button });
    }
  }

  function handleClose(button: HTMLButtonElement) {
    // Najpierw fokus: po usunięciu pola spadłby na <body>.
    button.focus();
    setResult(null);
  }

  function handleKeyDown(event: KeyboardEvent, button: HTMLButtonElement) {
    if (event.key === 'Escape') {
      event.preventDefault();
      handleClose(button);
    }
  }

  return (
    <section className="card__changes" aria-labelledby={headingId}>
      <h3 id={headingId} className="card__section-title">
        Kopiuj prompt
      </h3>
      <div className="prompts__buttons">
        {PROMPT_ROLES.map((role) => {
          const label = roleLabel(role, pull);
          return (
            <button
              key={role}
              type="button"
              className="btn btn--secondary prompts__button"
              aria-label={`${label}: kopiuj prompt, ${project.name}`}
              onClick={(event) => void handleCopy(role, event.currentTarget)}
            >
              {label}
            </button>
          );
        })}
      </div>
      <p aria-live="polite" className="prompts__message">
        {result?.kind === 'copied' ? `Skopiowano prompt: ${result.label}.` : ''}
      </p>
      {result?.kind === 'failed' ? (
        <div
          className="prompts__fallback"
          onKeyDown={(event) => handleKeyDown(event, result.button)}
        >
          <p role="alert" className="edit-form__alert">
            Nie udało się skopiować. Zaznacz i skopiuj tekst poniżej.
          </p>
          <label htmlFor={fieldId} className="edit-form__label">
            Treść promptu
          </label>
          <textarea
            ref={fieldRef}
            id={fieldId}
            className="edit-form__control prompts__field"
            rows={8}
            readOnly
            value={result.text}
          />
          <button
            type="button"
            className="btn btn--secondary prompts__close"
            onClick={() => handleClose(result.button)}
          >
            Zamknij
          </button>
        </div>
      ) : null}
    </section>
  );
}
