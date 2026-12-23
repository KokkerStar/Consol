import { useEffect, useRef, useState, type ReactNode } from 'react';
import type { RemoveResult, UpdateResult } from '../app/projectService';
import { latestChanges, safeHttpsUrl, STATUS_LABELS, type Project } from '../domain/project';
import type { ProjectEditInput } from '../domain/projectEdit';
import { ProjectEditForm } from './ProjectEditForm';
import { RemoveConfirm } from './RemoveConfirm';

type LinkEntry = {
  label: string;
  href: string;
};

type CardMode = 'view' | 'edit' | 'confirmRemove';

function getSafeLinks(project: Project): LinkEntry[] {
  const candidates: Array<{ label: string; url: string | null }> = [
    { label: 'Repo', url: project.links.repo },
    { label: 'PR', url: project.links.pr },
    { label: 'Wdrożenie', url: project.links.deploy },
  ];

  const safe: LinkEntry[] = [];
  for (const candidate of candidates) {
    const href = safeHttpsUrl(candidate.url);
    if (href !== null) {
      safe.push({ label: candidate.label, href });
    }
  }
  return safe;
}

export function ProjectCard({
  project,
  removed,
  onSave,
  onRemove,
  onEditingChange,
  children,
}: {
  project: Project;
  removed: boolean;
  onSave: (input: ProjectEditInput) => UpdateResult;
  onRemove: () => RemoveResult;
  onEditingChange: (editing: boolean) => void;
  /** Dodatkowa sekcja widoku, ukryta w trybie edycji. */
  children?: ReactNode;
}) {
  const [mode, setMode] = useState<CardMode>('view');
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const removeButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef<'edit' | 'remove' | null>(null);

  useEffect(() => {
    if (mode === 'view' && restoreFocusRef.current !== null) {
      const target = restoreFocusRef.current;
      restoreFocusRef.current = null;
      if (target === 'edit') {
        editButtonRef.current?.focus();
      } else {
        removeButtonRef.current?.focus();
      }
    }
  }, [mode]);

  const headingId = `project-${project.id}`;
  const changesHeadingId = `changes-${project.id}`;
  const changes = latestChanges(project);
  const links = getSafeLinks(project);
  const stageText = project.stage.trim() ? project.stage : '—';
  const nextStepText = project.nextStep.trim() ? project.nextStep : '—';
  const hasNotes = project.notes.trim().length > 0;

  function handleStartEdit() {
    setMode('edit');
    onEditingChange(true);
  }

  function handleDoneEdit() {
    restoreFocusRef.current = 'edit';
    setMode('view');
    onEditingChange(false);
  }

  function handleCancelRemove() {
    restoreFocusRef.current = 'remove';
    setMode('view');
  }

  return (
    <article className="card" aria-labelledby={headingId}>
      <header className="card__header">
        <h2 id={headingId} className="card__title">
          {project.name}
        </h2>
        <span className={`status status--${project.status}`}>{STATUS_LABELS[project.status]}</span>
      </header>

      {mode === 'edit' ? (
        <ProjectEditForm
          project={project}
          removed={removed}
          onSave={onSave}
          onDone={handleDoneEdit}
        />
      ) : (
        <>
          <dl className="card__meta">
            <div className="card__row">
              <dt className="card__term">Etap</dt>
              <dd className="card__value">{stageText}</dd>
            </div>
            <div className="card__row">
              <dt className="card__term">Następny krok</dt>
              <dd className="card__value">{nextStepText}</dd>
            </div>
            {hasNotes ? (
              <div className="card__row">
                <dt className="card__term">Notatki</dt>
                <dd className="card__value card__notes">{project.notes}</dd>
              </div>
            ) : null}
          </dl>

          <section className="card__changes" aria-labelledby={changesHeadingId}>
            <h3 id={changesHeadingId} className="card__section-title">
              Ostatnie zmiany
            </h3>
            {changes.length > 0 ? (
              <ul className="card__changes-list">
                {changes.map((change, index) => (
                  <li key={`${change.date}-${index}`} className="card__change-item">
                    <time className="card__change-date" dateTime={change.date}>
                      {change.date}
                    </time>
                    <span className="card__change-text">{change.text}</span>
                  </li>
                ))}
              </ul>
            ) : (
              <p className="card__empty">—</p>
            )}
          </section>

          {children}

          {mode === 'confirmRemove' ? (
            <RemoveConfirm name={project.name} onConfirm={onRemove} onCancel={handleCancelRemove} />
          ) : (
            <div className="card__footer">
              {links.length > 0 ? (
                <div className="card__links">
                  {links.map((link) => (
                    <a
                      key={link.label}
                      className="card__link"
                      href={link.href}
                      target="_blank"
                      rel="noopener noreferrer"
                    >
                      {link.label}
                    </a>
                  ))}
                </div>
              ) : null}
              <div className="card__actions">
                <button
                  ref={editButtonRef}
                  type="button"
                  className="card__edit-button"
                  aria-label={`Edytuj ${project.name}`}
                  onClick={handleStartEdit}
                >
                  Edytuj
                </button>
                <button
                  ref={removeButtonRef}
                  type="button"
                  className="card__remove-button"
                  aria-label={`Usuń ${project.name}`}
                  onClick={() => setMode('confirmRemove')}
                >
                  Usuń
                </button>
              </div>
            </div>
          )}
        </>
      )}
    </article>
  );
}
