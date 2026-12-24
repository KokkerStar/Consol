import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { createGithubService } from './app/githubService';
import { createProjectService } from './app/projectService';
import { createThemeService } from './app/themeService';
import { formatLocalDate } from './domain/projectEdit';
import { seedProjects } from './domain/seedProjects';
import { createGithubClient } from './github/githubClient';
import { createGithubCache, GITHUB_CACHE_KEY } from './storage/githubCache';
import { createProjectRepository, openStorage, STORAGE_KEY } from './storage/projectRepository';
import { createThemeStore, THEME_KEY } from './storage/themeStore';
import { App } from './ui/App';
import { applyTheme, fadeTheme } from './ui/applyTheme';

const storage = openStorage(() => window.localStorage);
const repository = createProjectRepository(storage);
const service = createProjectService({
  repository,
  seed: seedProjects,
  now: () => Date.now(),
  today: () => formatLocalDate(new Date()),
});

const github = createGithubService({
  client: createGithubClient({
    fetch: (...args) => window.fetch(...args),
    now: () => Date.now(),
  }),
  cache: createGithubCache(storage),
  now: () => Date.now(),
});

const darkQuery = window.matchMedia('(prefers-color-scheme: dark)');
const theme = createThemeService({
  store: createThemeStore(storage),
  system: {
    get: () => (darkQuery.matches ? 'dark' : 'light'),
    subscribe: (listener) => {
      darkQuery.addEventListener('change', listener);
      return () => darkQuery.removeEventListener('change', listener);
    },
  },
});
applyTheme(theme.getState());
theme.subscribe(() => fadeTheme(theme.getState()));

window.addEventListener('storage', (event) => {
  if (event.key === STORAGE_KEY || event.key === null) {
    service.refresh();
  }
  if (event.key === GITHUB_CACHE_KEY || event.key === null) {
    github.reload();
  }
  if (event.key === THEME_KEY || event.key === null) {
    theme.reload();
  }
});

createRoot(document.getElementById('root')!).render(
  <StrictMode>
    <App service={service} github={github} theme={theme} />
  </StrictMode>,
);

/** Dodatki do działającej aplikacji: ich błąd nie może jej zatrzymać. */
async function ignoreErrors(work: () => Promise<unknown> | undefined): Promise<void> {
  try {
    await work();
  } catch {
    // Bez service workera i trwałego zapisu aplikacja działa jak zwykła strona.
  }
}

if (import.meta.env.PROD) {
  if ('serviceWorker' in navigator) {
    window.addEventListener('load', () => {
      void ignoreErrors(() => navigator.serviceWorker.register('./sw.js'));
    });
  }
  void ignoreErrors(() => navigator.storage?.persist?.());
}
