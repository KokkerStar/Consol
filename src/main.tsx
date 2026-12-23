import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createProjectService } from './app/projectService';
import { formatLocalDate } from './domain/projectEdit';
import { seedProjects } from './domain/seedProjects';
import { createProjectRepository } from './storage/projectRepository';
import { App } from './ui/App';

const repository = createProjectRepository(window.localStorage);
const service = createProjectService({
  repository,
  seed: seedProjects,
  now: () => Date.now(),
  today: () => formatLocalDate(new Date()),
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App service={service} />
  </StrictMode>,
);
