import { useEffect, useRef, useState } from 'react';
import type { UpdateResult } from '../app/projectService';
import { latestChanges, safeHttpsUrl, STATUS_LABELS, type Project } from '../domain/project';
import type { ProjectEditInput } from '../domain/projectEdit';
import { ProjectEditForm } from './ProjectEditForm';

type LinkEntry = {
  label: string;
  href: string;
};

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
  onSave,
}: {
  project: Project;
  onSave: (input: ProjectEditInput) => UpdateResult;
}) {
  const [editing, setEditing] = useState(false);
  const editButtonRef = useRef<HTMLButtonElement>(null);
  const restoreFocusRef = useRef(false);

  useEffect(() => {
    if (!editing && restoreFocusRef.current) {
      restoreFocusRef.current = false;
      editButtonRef.current?.focus();
    }
  }, [editing]);

  const headingId = `project-${project.id}`;
  const changesHeadingId = `project-${project.id}-changes`;
  const changes = latestChanges(project);
  const links = getSafeLinks(project);
  const stageText = project.stage.trim() ? project.stage : '—';
  const nextStepText = project.nextStep.trim() ? project.nextStep : '—';
  const hasNotes = project.notes.trim().length > 0;

  function handleDone() {
    restoreFocusRef.current = true;
    setEditing(false);
  }

  return (
    <article className="card" aria-labelledby={headingId}>
      <header className="card__header">
        <h2 id={headingId} className="card__title">
          {project.name}
        </h2>
        <span className={`status status--${project.status}`}>{STATUS_LABELS[project.status]}</span>
      </header>

      {editing ? (
        <ProjectEditForm project={project} onSave={onSave} onDone={handleDone} />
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
            <button
              ref={editButtonRef}
              type="button"
              className="card__edit-button"
              aria-label={`Edytuj ${project.name}`}
              onClick={() => setEditing(true)}
            >
              Edytuj
            </button>
          </div>
        </>
      )}
    </article>
  );
}
