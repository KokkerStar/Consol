import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { seedProjects } from './domain/seedProjects';
import { App } from './ui/App';

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App projects={seedProjects} />
  </StrictMode>,
);
