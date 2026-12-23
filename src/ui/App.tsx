import { useSyncExternalStore } from 'react';
import type { ProjectService } from '../app/projectService';
import { sortProjects } from '../domain/project';
import './App.css';
import { ProjectCard } from './ProjectCard';

export function App({ service }: { service: ProjectService }) {
  const state = useSyncExternalStore(service.subscribe, service.getState);

  return (
    <div className="app">
      <header className="app__header">
        <h1 className="app__title">Consol</h1>
        <p className="app__subtitle">Panel kontroli projektów</p>
      </header>

      <main>
        {state.kind === 'error' ? (
          <p role="alert" className="app__error">
            Nie udało się odczytać zapisanych danych. Dane w przeglądarce zostały bez zmian.
          </p>
        ) : (
          <ul className="board">
            {sortProjects(state.projects).map((project) => (
              <li key={project.id} className="board__item">
                <ProjectCard
                  project={project}
                  onSave={(input) => service.updateProject(project.id, input)}
                />
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
