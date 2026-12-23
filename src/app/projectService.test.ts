import { describe, expect, it, vi } from 'vitest';
import type { Project } from '../domain/project';
import { toEditInput } from '../domain/projectEdit';
import { seedProjects } from '../domain/seedProjects';
import {
  createMemoryStorage,
  createProjectRepository,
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
