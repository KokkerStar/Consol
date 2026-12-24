import { useEffect, useRef, useState, useSyncExternalStore } from 'react';
import type { GithubService, RefreshSummary } from '../app/githubService';
import type {
  AddResult,
  ExportResult,
  ImportResult,
  ProjectService,
  RemoveResult,
  UpdateResult,
} from '../app/projectService';
import type { ThemeService } from '../app/themeService';
import { parseRepoRef, projectRepos, repoKey } from '../domain/github';
import type { Project } from '../domain/project';
import type { ProjectEditInput } from '../domain/projectEdit';
import {
  boardProjects,
  countByFilter,
  FILTER_LABELS,
  matchesFilter,
  type StatusFilter,
} from '../domain/statusFilter';
import { AddProjectForm } from './AddProjectForm';
import './App.css';
import { BackupPanel } from './BackupPanel';
import { downloadTextFile } from './downloadTextFile';
import { GithubLimit } from './GithubLimit';
import { GithubRefreshButton } from './GithubRefreshButton';
import { GithubSection } from './GithubSection';
import { IconPanel } from './IconPanel';
import { FilterIcon, GearIcon } from './icons';
import { ProjectCard } from './ProjectCard';
import { PromptSection } from './PromptSection';
import { ShowAllButton } from './ShowAllButton';
import { StatusFilterBar } from './StatusFilterBar';
import { ThemeToggle } from './ThemeToggle';

const FETCHING_MESSAGE = 'Pobieram dane z GitHuba…';

function refreshMessage({ updated, failed, stopped }: RefreshSummary): string {
  if (stopped === 'rateLimited') {
    return 'GitHub ograniczył liczbę zapytań. Pokazuję ostatnio pobrane dane.';
  }
  if (stopped === 'network') {
    return 'Brak połączenia z GitHubem. Pokazuję ostatnio pobrane dane.';
  }
  if (failed > 0 && updated === 0) {
    return 'Nie udało się odświeżyć danych z GitHuba. Pokazuję ostatnio pobrane dane.';
  }
  return failed > 0
    ? `Odświeżono dane z GitHuba. Repo z błędem: ${failed}.`
    : 'Odświeżono dane z GitHuba.';
}

export function App({
  service,
  github,
  theme,
}: {
  service: ProjectService;
  github: GithubService;
  theme: ThemeService;
}) {
  const state = useSyncExternalStore(service.subscribe, service.getState);
  const githubState = useSyncExternalStore(github.subscribe, github.getState);
  const themeState = useSyncExternalStore(theme.subscribe, theme.getState);
  const [filter, setFilter] = useState<StatusFilter>('all');
  const [drafts, setDrafts] = useState<ReadonlyMap<string, Project>>(() => new Map());
  const [statusMessage, setStatusMessage] = useState('');
  const mainRef = useRef<HTMLElement>(null);

  if (state.kind === 'error' && (drafts.size > 0 || statusMessage !== '')) {
    setDrafts(new Map());
    setStatusMessage('');
  }

  const repos = state.kind === 'ready' ? projectRepos(state.projects) : [];
  // Tekst, nie tablica: nowa tablica przy każdym renderze pytałaby GitHuba bez końca.
  const repoSet = repos.map(repoKey).sort().join(' ');

  useEffect(() => {
    const current = service.getState();
    if (repoSet !== '' && current.kind === 'ready') {
      void github.refreshStale(projectRepos(current.projects));
    }
  }, [service, github, repoSet]);

  async function handleGithubRefresh() {
    setStatusMessage(FETCHING_MESSAGE);
    const message = refreshMessage(await github.refreshAll(repos));
    // Nowszy komunikat, np. „Dodano projekt…”, zostaje.
    setStatusMessage((prev) => (prev === '' || prev === FETCHING_MESSAGE ? message : prev));
  }

  function renderRepoSections(project: Project) {
    const repo = parseRepoRef(project.links.repo);
    if (repo === null) return null;
    const entry = githubState.entries.get(repoKey(repo)) ?? null;
    return (
      <>
        <GithubSection repo={repo} entry={entry} />
        <PromptSection project={project} repo={repo} snapshot={entry?.snapshot ?? null} />
      </>
    );
  }

  function handleFilterChange(nextFilter: StatusFilter) {
    setFilter(nextFilter);
    setStatusMessage('');
  }

  function handleShowAll() {
    setFilter('all');
    setStatusMessage('');
    mainRef.current?.focus({ preventScroll: true });
  }

  function handleAdd(name: string): AddResult {
    const result = service.addProject(name);
    if (result.ok) {
      if (!matchesFilter(result.project.status, filter)) {
        setFilter('all');
      }
      setStatusMessage(`Dodano projekt „${result.project.name}”.`);
    } else {
      setStatusMessage('');
    }
    return result;
  }

  function handleSave(project: Project, input: ProjectEditInput): UpdateResult {
    const result = service.updateProject(project.id, input);
    if (!result.ok) {
      if (result.reason === 'notFound') {
        setStatusMessage('');
        service.refresh();
      }
      return result;
    }
    if (!matchesFilter(input.status, filter)) {
      setStatusMessage(
        `Zapisano „${project.name}”. Karta jest poza filtrem „${FILTER_LABELS[filter]}”.`,
      );
    } else {
      setStatusMessage('');
    }
    return result;
  }

  function handleEditingChange(project: Project, editing: boolean) {
    if (editing) {
      setStatusMessage('');
      setDrafts((prev) => {
        const next = new Map(prev);
        next.set(project.id, project);
        return next;
      });
      return;
    }

    setDrafts((prev) => {
      if (!prev.has(project.id)) return prev;
      const next = new Map(prev);
      next.delete(project.id);
      return next;
    });

    const currentState = service.getState();
    const current =
      currentState.kind === 'ready'
        ? currentState.projects.find((p) => p.id === project.id)
        : undefined;
    if (!current || !matchesFilter(current.status, filter)) {
      mainRef.current?.focus({ preventScroll: true });
    }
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

  function handleExport(): ExportResult {
    const result = service.exportBackup();
    if (result.ok) {
      downloadTextFile(result.fileName, result.text);
      setStatusMessage(`Przygotowano plik „${result.fileName}”.`);
    } else {
      setStatusMessage('');
    }
    return result;
  }

  function handleImport(projects: readonly Project[]): ImportResult {
    const result = service.importBackup(projects);
    if (result.ok) {
      setFilter('all');
      setStatusMessage(`Zaimportowano kopię. Liczba projektów: ${projects.length}.`);
      mainRef.current?.focus({ preventScroll: true });
    } else {
      setStatusMessage('');
    }
    return result;
  }

  const serviceProjectIds =
    state.kind === 'ready' ? new Set(state.projects.map((p) => p.id)) : null;
  const counts = state.kind === 'ready' ? countByFilter(state.projects) : null;
  const showFilter = counts !== null && counts.all > 0;
  const visibleProjects =
    state.kind === 'ready'
      ? boardProjects(state.projects, filter, Array.from(drafts.values()))
      : [];

  return (
    <div className="app">
      <header className="app__header">
        <div className="app__bar">
          <div className="app__heading">
            <h1 className="app__title">Consol</h1>
            <p className="app__subtitle">Panel kontroli projektów</p>
          </div>
          <div className="app__tools">
            <ThemeToggle theme={themeState} onChange={theme.setTheme} />
            {/* Stałe klucze: otwarty panel zostaje, gdy sąsiednia ikona znika. */}
            {repos.length > 0 ? (
              <GithubRefreshButton
                key="refresh"
                loading={githubState.loading}
                onRefresh={handleGithubRefresh}
              />
            ) : null}
            {showFilter ? (
              <IconPanel
                key="filter"
                icon={<FilterIcon />}
                label={`Filtr: ${FILTER_LABELS[filter]}, projekty: ${counts[filter]}`}
                title="Filtr statusu"
                badge={counts[filter]}
                active={filter !== 'all'}
              >
                {(close) => (
                  <StatusFilterBar
                    counts={counts}
                    value={filter}
                    onChange={(nextFilter) => {
                      handleFilterChange(nextFilter);
                      close();
                    }}
                  />
                )}
              </IconPanel>
            ) : null}
            <IconPanel
              key="settings"
              icon={<GearIcon />}
              label="Ustawienia i dane"
              title="Ustawienia i dane"
            >
              {() => (
                <BackupPanel
                  boardCount={state.kind === 'ready' ? state.projects.length : null}
                  editing={drafts.size > 0}
                  onExport={handleExport}
                  onImport={handleImport}
                  onAttempt={() => setStatusMessage('')}
                />
              )}
            </IconPanel>
          </div>
        </div>
        <p role="status" className="app__status">
          {statusMessage}
        </p>
        {repos.length > 0 ? <GithubLimit blockedUntil={githubState.blockedUntil} /> : null}
      </header>

      <main ref={mainRef} tabIndex={-1} className="app__main">
        {state.kind === 'error' ? (
          <p role="alert" className="app__error">
            Nie udało się odczytać zapisanych danych. Dane w przeglądarce zostały bez zmian. Możesz
            odtworzyć tablicę z pliku kopii: otwórz „Ustawienia i dane” i wybierz „Importuj kopię”.
          </p>
        ) : (
          <AddProjectForm onAdd={handleAdd} />
        )}
        {showFilter && filter !== 'all' ? (
          <div className="filter-note">
            <p className="filter-note__text">Filtr: {FILTER_LABELS[filter]}</p>
            <ShowAllButton label="Wyczyść filtr" onClick={handleShowAll} />
          </div>
        ) : null}
        {state.kind === 'error' ? null : visibleProjects.length === 0 ? (
          state.projects.length === 0 ? (
            <p className="board-empty">Brak projektów. Wpisz nazwę powyżej i wybierz plus.</p>
          ) : (
            <div className="board-empty board-empty--filter">
              <p className="board-empty__text">
                Brak projektów w filtrze „{FILTER_LABELS[filter]}”.
              </p>
              <ShowAllButton label="Pokaż wszystkie" onClick={handleShowAll} />
            </div>
          )
        ) : (
          <ul className="board">
            {visibleProjects.map((project) => (
              <li key={project.id} className="board__item">
                <ProjectCard
                  project={project}
                  removed={serviceProjectIds !== null && !serviceProjectIds.has(project.id)}
                  onSave={(input) => handleSave(project, input)}
                  onRemove={() => handleRemove(project)}
                  onEditingChange={(editing) => handleEditingChange(project, editing)}
                >
                  {renderRepoSections(project)}
                </ProjectCard>
              </li>
            ))}
          </ul>
        )}
      </main>
    </div>
  );
}
