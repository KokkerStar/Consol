import { describe, expect, it, vi } from 'vitest';
import { parseBackup } from '../domain/backup';
import type { Project } from '../domain/project';
import { toEditInput } from '../domain/projectEdit';
import { seedProjects } from '../domain/seedProjects';
import {
  createMemoryStorage,
  createProjectRepository,
  openStorage,
  STORAGE_KEY,
  type StorageLike,
} from '../storage/projectRepository';
import { createProjectService } from './projectService';

const menu = seedProjects.find((p) => p.id === 'menu')!;

function setup(storage: StorageLike = createMemoryStorage()) {
  const service = createProjectService({
    repository: createProjectRepository(storage),
    seed: seedProjects,
    now: () => 1000,
    today: () => '2026-12-20',
  });
  return { service, storage };
}

function stored(storage: StorageLike): Project[] {
  return (JSON.parse(storage.getItem(STORAGE_KEY)!) as { projects: Project[] }).projects;
}

describe('createProjectService — start', () => {
  it('saves and shows the seed on first run', () => {
    const { service, storage } = setup();
    expect(service.getState()).toEqual({ kind: 'ready', projects: seedProjects });
    expect(stored(storage)).toEqual(seedProjects);
  });

  it('reads only the stored projects afterwards', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, projects: [menu] }),
    });
    expect(setup(storage).service.getState()).toEqual({ kind: 'ready', projects: [menu] });
  });

  it.each([
    ['broken JSON', '{'],
    ['invalid project', JSON.stringify({ version: 1, projects: [{ ...menu, status: 'paused' }] })],
  ])('shows error and keeps storage untouched for %s', (_, raw) => {
    const storage = createMemoryStorage({ [STORAGE_KEY]: raw });
    const { service } = setup(storage);
    expect(service.getState()).toEqual({ kind: 'error' });
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
  });
});

describe('createProjectService — updateProject', () => {
  it('updates state and storage and notifies once', () => {
    const { service, storage } = setup();
    const listener = vi.fn();
    service.subscribe(listener);
    const before = service.getState();
    expect(service.getState()).toBe(before);

    const result = service.updateProject('menu', { ...toEditInput(menu), stage: 'T27' });

    expect(result).toEqual({ ok: true });
    expect(listener).toHaveBeenCalledTimes(1);
    const state = service.getState();
    expect(state).not.toBe(before);
    if (state.kind !== 'ready') throw new Error('expected ready');
    expect(state.projects.find((p) => p.id === 'menu')).toMatchObject({
      stage: 'T27',
      updatedAt: 1000,
    });
    expect(stored(storage).find((p) => p.id === 'menu')?.stage).toBe('T27');
  });

  it('rejects invalid input without touching state or storage', () => {
    const { service, storage } = setup();
    const listener = vi.fn();
    service.subscribe(listener);
    const before = service.getState();
    const raw = storage.getItem(STORAGE_KEY);

    const result = service.updateProject('menu', {
      ...toEditInput(menu),
      links: { repo: 'http://x.pl', pr: '', deploy: '' },
    });

    expect(result).toEqual({ ok: false, reason: 'invalid', errors: { repo: 'notHttps' } });
    expect(service.getState()).toBe(before);
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
    expect(listener).not.toHaveBeenCalled();
  });

  it('returns notFound for an unknown id', () => {
    const { service } = setup();
    expect(service.updateProject('nope', toEditInput(menu))).toEqual({
      ok: false,
      reason: 'notFound',
    });
  });

  it('returns saveFailed and keeps state when setItem throws', () => {
    const memory = createMemoryStorage();
    let failSave = false;
    const storage: StorageLike = {
      getItem: (key) => memory.getItem(key),
      setItem: (key, value) => {
        if (failSave) throw new Error('quota');
        memory.setItem(key, value);
      },
    };
    const { service } = setup(storage);
    const before = service.getState();
    failSave = true;

    const result = service.updateProject('menu', { ...toEditInput(menu), stage: 'T27' });

    expect(result).toEqual({ ok: false, reason: 'saveFailed' });
    expect(service.getState()).toBe(before);
  });

  it('stops notifying after unsubscribe', () => {
    const { service } = setup();
    const listener = vi.fn();
    const unsubscribe = service.subscribe(listener);
    unsubscribe();
    service.updateProject('menu', { ...toEditInput(menu), stage: 'T27' });
    expect(listener).not.toHaveBeenCalled();
  });
});

const ideas = seedProjects.find((p) => p.id === 'ideas')!;

function projectsOf(service: ReturnType<typeof setup>['service']): readonly Project[] {
  const state = service.getState();
  if (state.kind !== 'ready') throw new Error('expected ready');
  return state.projects;
}

/** Pamięć, której zapis można zepsuć po starcie serwisu. */
function flakyStorage() {
  const memory = createMemoryStorage();
  const control = { failSave: false };
  const storage: StorageLike = {
    getItem: (key) => memory.getItem(key),
    setItem: (key, value) => {
      if (control.failSave) throw new Error('quota');
      memory.setItem(key, value);
    },
  };
  return { storage, control };
}

describe('createProjectService — addProject', () => {
  it('appends an idea to state and storage and notifies once', () => {
    const { service, storage } = setup();
    const listener = vi.fn();
    service.subscribe(listener);

    const result = service.addProject(' Nowy pomysł ');

    if (!result.ok) throw new Error('expected ok');
    expect(result.project).toMatchObject({
      id: 'nowy-pomysl',
      name: 'Nowy pomysł',
      status: 'idea',
      updatedAt: 1000,
    });
    expect(projectsOf(service)).toEqual([...seedProjects, result.project]);
    expect(stored(storage)).toEqual([...seedProjects, result.project]);
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('rejects an empty name and keeps state on a failed save', () => {
    const { storage, control } = flakyStorage();
    const { service } = setup(storage);
    const before = service.getState();
    expect(service.addProject('')).toEqual({ ok: false, reason: 'invalid', error: 'empty' });
    control.failSave = true;
    expect(service.addProject('Nowy')).toEqual({ ok: false, reason: 'saveFailed' });
    expect(service.getState()).toBe(before);
  });
});

describe('createProjectService — removeProject', () => {
  it('removes the project from state and storage', () => {
    const { service, storage } = setup();
    expect(service.removeProject('menu')).toEqual({ ok: true });
    expect(projectsOf(service).map((p) => p.id)).not.toContain('menu');
    expect(stored(storage)).toEqual(projectsOf(service));
  });

  it('keeps an empty board after removing the last project', () => {
    const storage = createMemoryStorage({
      [STORAGE_KEY]: JSON.stringify({ version: 1, projects: [menu] }),
    });
    setup(storage).service.removeProject('menu');
    expect(setup(storage).service.getState()).toEqual({ kind: 'ready', projects: [] });
  });

  it('succeeds when another window already removed the project', () => {
    const { service: a, storage } = setup();
    const { service: b } = setup(storage);
    const listener = vi.fn();
    b.subscribe(listener);
    a.removeProject('menu');
    expect(b.removeProject('menu')).toEqual({ ok: true });
    expect(b.getState()).toEqual(a.getState());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('keeps state on a failed save', () => {
    const { storage, control } = flakyStorage();
    const { service } = setup(storage);
    const before = service.getState();
    control.failSave = true;
    expect(service.removeProject('menu')).toEqual({ ok: false, reason: 'saveFailed' });
    expect(service.getState()).toBe(before);
  });
});

describe('createProjectService — two windows', () => {
  const actions: Array<[string, (b: ReturnType<typeof setup>['service']) => void]> = [
    ['updateProject', (b) => b.updateProject('ideas', { ...toEditInput(ideas), stage: 'T17' })],
    ['addProject', (b) => b.addProject('Nowy')],
    ['removeProject', (b) => b.removeProject('ideas')],
  ];

  it.each(actions)('%s keeps a change saved by the other window', (_, act) => {
    const { service: a, storage } = setup();
    const { service: b } = setup(storage);
    a.updateProject('menu', { ...toEditInput(menu), stage: 'T27' });

    act(b);

    expect(stored(storage).find((p) => p.id === 'menu')?.stage).toBe('T27');
    expect(stored(storage)).not.toEqual(projectsOf(a));
    expect(projectsOf(b)).toEqual(stored(storage));
  });

  it('never overwrites data corrupted after start', () => {
    const { service, storage } = setup();
    const before = service.getState();
    const listener = vi.fn();
    service.subscribe(listener);
    storage.setItem(STORAGE_KEY, '{');

    const failed = { ok: false, reason: 'saveFailed' };
    expect(service.updateProject('menu', toEditInput(menu))).toEqual(failed);
    expect(service.addProject('Nowy')).toEqual(failed);
    expect(service.removeProject('menu')).toEqual(failed);

    expect(storage.getItem(STORAGE_KEY)).toBe('{');
    expect(service.getState()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });
});

describe('createProjectService — refresh', () => {
  it('shows what the other window saved', () => {
    const { service: a, storage } = setup();
    const { service: b } = setup(storage);
    const listener = vi.fn();
    b.subscribe(listener);
    a.addProject('Nowy');
    b.refresh();
    expect(b.getState()).toEqual(a.getState());
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('switches to error on corrupt data without saving', () => {
    const { service, storage } = setup();
    storage.setItem(STORAGE_KEY, '{');
    service.refresh();
    expect(service.getState()).toEqual({ kind: 'error' });
    expect(storage.getItem(STORAGE_KEY)).toBe('{');
  });

  it('keeps state and saves nothing when the key is gone', () => {
    let raw: string | null = null;
    const { service } = setup({
      getItem: () => raw,
      setItem: (_, value) => {
        raw = value;
      },
    });
    const before = service.getState();
    raw = null;
    service.refresh();
    expect(service.getState()).toBe(before);
    expect(raw).toBeNull();
  });
});

describe('createProjectService — blocked storage', () => {
  it('starts in the error state', () => {
    const { service } = setup(
      openStorage(() => {
        throw new Error('SecurityError');
      }),
    );
    expect(service.getState()).toEqual({ kind: 'error' });
  });
});

describe('createProjectService — backup', () => {
  it('exports the freshest stored projects without changing anything', () => {
    const { service: a, storage } = setup();
    const { service: b } = setup(storage);
    a.updateProject('menu', { ...toEditInput(menu), stage: 'T27 z okna A' });
    const raw = storage.getItem(STORAGE_KEY);
    const before = b.getState();
    const listener = vi.fn();
    b.subscribe(listener);

    const result = b.exportBackup();

    if (!result.ok) throw new Error('expected ok');
    expect(result.fileName).toBe('consol-kopia-2026-12-20.json');
    expect(parseBackup(result.text)).toEqual({
      ok: true,
      backup: {
        format: 'consol-backup',
        version: 1,
        exportedAt: 1000,
        projects: stored(storage),
      },
    });
    expect(result.text).toContain('T27 z okna A');
    expect(storage.getItem(STORAGE_KEY)).toBe(raw);
    expect(b.getState()).toBe(before);
    expect(listener).not.toHaveBeenCalled();
  });

  it('does not export unreadable data', () => {
    const { service, storage } = setup();
    const before = service.getState();
    storage.setItem(STORAGE_KEY, '{');
    expect(service.exportBackup()).toEqual({ ok: false, reason: 'readFailed' });
    expect(storage.getItem(STORAGE_KEY)).toBe('{');
    expect(service.getState()).toBe(before);
  });

  it('replaces all projects, also for another window after refresh', () => {
    const { service, storage } = setup();
    const { service: other } = setup(storage);
    const listener = vi.fn();
    service.subscribe(listener);
    expect(service.importBackup([menu])).toEqual({ ok: true });
    expect(listener).toHaveBeenCalledTimes(1);
    expect(service.getState()).toEqual({ kind: 'ready', projects: [menu] });
    expect(stored(storage)).toEqual([menu]);
    expect(setup(storage).service.getState()).toEqual({ kind: 'ready', projects: [menu] });
    other.refresh();
    expect(other.getState()).toEqual({ kind: 'ready', projects: [menu] });
  });

  it('recovers from unreadable data', () => {
    const { service, storage } = setup(createMemoryStorage({ [STORAGE_KEY]: '{' }));
    expect(service.getState()).toEqual({ kind: 'error' });
    expect(service.importBackup([menu])).toEqual({ ok: true });
    expect(service.getState()).toEqual({ kind: 'ready', projects: [menu] });
    expect(stored(storage)).toEqual([menu]);
  });

  it('keeps everything when the import cannot be saved', () => {
    const memory = createMemoryStorage();
    setup(memory);
    const raw = memory.getItem(STORAGE_KEY);
    const { service } = setup({
      getItem: (key) => memory.getItem(key),
      setItem: () => {
        throw new Error('quota');
      },
    });
    const before = service.getState();
    const listener = vi.fn();
    service.subscribe(listener);
    expect(service.importBackup([menu])).toEqual({ ok: false, reason: 'saveFailed' });
    expect(service.getState()).toBe(before);
    expect(memory.getItem(STORAGE_KEY)).toBe(raw);
    expect(listener).not.toHaveBeenCalled();
  });
});
