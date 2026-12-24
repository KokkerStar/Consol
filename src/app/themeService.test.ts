import { describe, expect, it, vi } from 'vitest';
import { createMemoryStorage, openStorage } from '../storage/projectRepository';
import { createThemeStore, THEME_KEY } from '../storage/themeStore';
import { createThemeService, type Theme } from './themeService';

function setup(saved?: string, storage = createMemoryStorage(saved ? { [THEME_KEY]: saved } : {})) {
  let current: Theme = 'light';
  let notify = () => {};
  const service = createThemeService({
    store: createThemeStore(storage),
    system: {
      get: () => current,
      subscribe: (listener) => {
        notify = listener;
        return () => {};
      },
    },
  });
  const listener = vi.fn();
  const unsubscribe = service.subscribe(listener);
  const setSystem = (theme: Theme) => {
    current = theme;
    notify();
  };
  return { service, storage, listener, unsubscribe, setSystem };
}

describe('themeService', () => {
  it('follows the system until the first choice', () => {
    const { service, storage, listener, setSystem } = setup();
    expect(service.getState()).toBe('light');
    setSystem('dark');
    expect(service.getState()).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);
    expect(storage.getItem(THEME_KEY)).toBeNull();

    service.setTheme('dark');
    expect(storage.getItem(THEME_KEY)).toBe('dark');
    setSystem('light');
    expect(service.getState()).toBe('dark');
    expect(listener).toHaveBeenCalledTimes(1);
  });

  it('starts from the saved choice', () => {
    expect(setup('dark').service.getState()).toBe('dark');
    expect(setup('blue').service.getState()).toBe('light');
  });

  it('takes over a choice made or cleared in another window', () => {
    const { service, storage, listener } = setup();
    storage.setItem(THEME_KEY, 'dark');
    service.reload();
    expect(service.getState()).toBe('dark');
    storage.setItem(THEME_KEY, '');
    service.reload();
    expect(service.getState()).toBe('light');
    expect(listener).toHaveBeenCalledTimes(2);
  });

  it('changes the theme in this window when saving fails', () => {
    const blocked = openStorage(() => {
      throw new Error('blocked');
    });
    const { service, setSystem } = setup(undefined, blocked);
    service.setTheme('dark');
    setSystem('light');
    expect(service.getState()).toBe('dark');
  });

  it('stops notifying after unsubscribe', () => {
    const { service, listener, unsubscribe } = setup();
    unsubscribe();
    service.setTheme('dark');
    expect(listener).not.toHaveBeenCalled();
  });
});
