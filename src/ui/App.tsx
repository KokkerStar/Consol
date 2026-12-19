import { sortProjects, type Project } from '../domain/project';
import './App.css';
import { ProjectCard } from './ProjectCard';

export function App({ projects }: { projects: readonly Project[] }) {
  const sorted = sortProjects(projects);

  return (
    <div className="app">
      <header className="app__header">
        <h1 className="app__title">Consol</h1>
        <p className="app__subtitle">Panel kontroli projektów</p>
      </header>

      <main>
        <ul className="board">
          {sorted.map((project) => (
            <li key={project.id} className="board__item">
              <ProjectCard project={project} />
            </li>
          ))}
        </ul>
      </main>
    </div>
  );
}
