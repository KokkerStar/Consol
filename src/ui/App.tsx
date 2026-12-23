import { useRef, useState, useSyncExternalStore } from 'react';
import type { AddResult, ProjectService, RemoveResult } from '../app/projectService';
import { sortProjects, type Project } from '../domain/project';
import { AddProjectForm } from './AddProjectForm';
import './App.css';
import { ProjectCard } from './ProjectCard';

export function App({ service }: { service: ProjectService }) {
  const state = useSyncExternalStore(service.subscribe, service.getState);
  const [statusMessage, setStatusMessage] = useState('');
  const mainRef = useRef<HTMLElement>(null);

  function handleAdd(name: string): AddResult {
    const result = service.addProject(name);
    setStatusMessage(result.ok ? `Dodano projekt „${result.project.name}”.` : '');
    return result;
  }

  function handleRemove(project: Project): RemoveResult {
    const result = service.removeProject(project.id);
    if (result.ok) {
      setStatusMessage(`Usunięto projekt „${project.name}”.`);
      mainRef.current?.focus({ preventScroll: true });
    } else {
      setStatusMessage('');
    }
    return result;
  }

  return (
    <div className="app">
      <header className="app__header">
        <h1 className="app__title">Consol</h1>
        <p className="app__subtitle">Panel kontroli projektów</p>
      </header>

      <main ref={mainRef} tabIndex={-1} className="app__main">
        {state.kind === 'error' ? (
          <p role="alert" className="app__error">
            Nie udało się odczytać zapisanych danych. Dane w przeglądarce zostały bez zmian.
          </p>
        ) : (
          <>
            <AddProjectForm onAdd={handleAdd} />
            <p role="status" className="app__status">
              {statusMessage}
            </p>
            {state.projects.length === 0 ? (
              <p className="board-empty">Brak projektów. Wpisz nazwę powyżej i wybierz „Dodaj”.</p>
            ) : (
              <ul className="board">
                {sortProjects(state.projects).map((project) => (
                  <li key={project.id} className="board__item">
                    <ProjectCard
                      project={project}
                      onSave={(input) => service.updateProject(project.id, input)}
                      onRemove={() => handleRemove(project)}
                    />
                  </li>
                ))}
              </ul>
            )}
          </>
        )}
      </main>
    </div>
  );
}
